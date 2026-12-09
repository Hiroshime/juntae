import { Prisma, type CommunityRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { isTransactionConflict } from "@/lib/db/transaction-conflict";
import type { SecretSantaDetail, SecretSantaSummary, SecretSantaPair } from "@/lib/secret-santa";
import {
  MAX_SECRET_SANTA_PARTICIPANTS,
  secretSantaSchema,
  type SecretSantaInput,
} from "@/lib/validation/secret-santa";
import { generateSecretSantaAssignments } from "@/server/domain/secret-santa";
import { AppError, assertFound } from "@/server/errors";

function selection(communityId: string) {
  return {
    id: true,
    communityId: true,
    createdById: true,
    createdByName: true,
    title: true,
    description: true,
    registrationClosesAt: true,
    timezone: true,
    drawnAt: true,
    createdAt: true,
    participants: {
      orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        userId: true,
        name: true,
        user: {
          select: {
            name: true,
            memberships: { where: { communityId }, select: { displayName: true } },
          },
        },
      },
    },
  } satisfies Prisma.SecretSantaDrawSelect;
}
type Draw = Prisma.SecretSantaDrawGetPayload<{ select: ReturnType<typeof selection> }>;
type Participant = Draw["participants"][number];
const isAdmin = (role: CommunityRole) => role === "OWNER" || role === "ADMIN";
const currentName = (person: Participant) =>
  person.user?.memberships[0]?.displayName || person.user?.name || person.name;
const eligible = (draw: Draw) =>
  draw.drawnAt ? draw.participants : draw.participants.filter((p) => p.user?.memberships.length);

async function membership(db: Prisma.TransactionClient, userId: string, communityId: string) {
  return assertFound(
    await db.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
      select: { role: true, displayName: true, user: { select: { name: true } } },
    }),
    "Você não participa desta comunidade.",
  );
}
async function load(
  db: Prisma.TransactionClient,
  userId: string,
  communityId: string,
  drawId: string,
) {
  const member = await membership(db, userId, communityId);
  const draw = assertFound(
    await db.secretSantaDraw.findFirst({
      where: { id: drawId, communityId },
      select: selection(communityId),
    }),
    "Amigo secreto não encontrado.",
  );
  return { draw, member };
}
function summary(draw: Draw, userId: string, role: CommunityRole): SecretSantaSummary {
  const now = new Date();
  const people = eligible(draw);
  const canManage = draw.createdById === userId || isAdmin(role);
  const status = draw.drawnAt ? "DRAWN" : now < draw.registrationClosesAt ? "OPEN" : "READY";
  return {
    id: draw.id,
    title: draw.title,
    description: draw.description,
    registrationClosesAt: draw.registrationClosesAt.toISOString(),
    timezone: draw.timezone,
    status,
    drawnAt: draw.drawnAt?.toISOString() ?? null,
    createdAt: draw.createdAt.toISOString(),
    createdByName: draw.createdByName,
    participantCount: people.length,
    participating: people.some((p) => p.userId === userId),
    canManage,
    canDraw: canManage && status === "READY" && people.length >= 2,
    canReveal: isAdmin(role) && status === "DRAWN",
    serverNow: now.toISOString(),
  };
}
async function detail(
  db: Prisma.TransactionClient,
  draw: Draw,
  userId: string,
  role: CommunityRole,
): Promise<SecretSantaDetail> {
  const people = eligible(draw);
  const mine = draw.drawnAt && people.find((person) => person.userId === userId);
  // The default path selects ONE assignment, scoped by the authenticated giver. Never preload all pairs.
  const assignment = mine
    ? await db.secretSantaAssignment.findUnique({
        where: { drawId_giverId: { drawId: draw.id, giverId: mine.id } },
        select: { recipient: { select: { id: true, name: true } } },
      })
    : null;
  return {
    ...summary(draw, userId, role),
    participants: people.map((person) => ({
      id: person.id,
      name: draw.drawnAt ? person.name : currentName(person),
    })),
    myRecipient: assignment?.recipient ?? null,
  };
}
async function mutation<T>(
  userId: string,
  communityId: string,
  drawId: string,
  operation: (db: Prisma.TransactionClient, draw: Draw, role: CommunityRole) => Promise<T>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(
        async (db) => {
          await db.$queryRaw`SELECT "id" FROM "SecretSantaDraw" WHERE "id" = ${drawId}::uuid AND "communityId" = ${communityId}::uuid FOR UPDATE`;
          const { draw, member } = await load(db, userId, communityId, drawId);
          return operation(db, draw, member.role);
        },
        { timeout: 15_000 },
      );
    } catch (error) {
      if (isTransactionConflict(error)) {
        if (attempt < 2) continue;
        throw new AppError(
          "O amigo secreto foi atualizado. Recarregue a página e tente novamente.",
          409,
          "DRAW_CHANGED",
        );
      }
      throw error;
    }
  }
}

export async function createSecretSanta(
  userId: string,
  communityId: string,
  input: SecretSantaInput,
): Promise<SecretSantaDetail> {
  const parsed = secretSantaSchema.safeParse(input);
  if (!parsed.success)
    throw new AppError(parsed.error.issues[0]?.message ?? "Confira os dados do amigo secreto.");
  return prisma.$transaction(async (db) => {
    const member = await membership(db, userId, communityId);
    if (new Date(parsed.data.registrationClosesAt) <= new Date())
      throw new AppError(
        "O prazo de inscrição deve ser uma data e horário futuros.",
        400,
        "INVALID_DEADLINE",
      );
    const draw = await db.secretSantaDraw.create({
      data: {
        ...parsed.data,
        communityId,
        createdById: userId,
        createdByName: member.displayName || member.user.name,
      },
      select: selection(communityId),
    });
    return detail(db, draw, userId, member.role);
  });
}
export async function listSecretSantas(
  userId: string,
  communityId: string,
  options: { page?: number; take?: number } = {},
) {
  const page = Math.max(1, Math.floor(options.page || 1));
  const take = Math.max(1, Math.min(50, Math.floor(options.take || 20)));
  return prisma.$transaction(
    async (db) => {
      const member = await membership(db, userId, communityId);
      const draws = await db.secretSantaDraw.findMany({
        where: { communityId },
        select: selection(communityId),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * take,
        take: take + 1,
      });
      return {
        draws: draws.slice(0, take).map((draw) => summary(draw, userId, member.role)),
        page,
        hasMore: draws.length > take,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
export async function getSecretSanta(
  userId: string,
  communityId: string,
  drawId: string,
): Promise<SecretSantaDetail> {
  return prisma.$transaction(
    async (db) => {
      const { draw, member } = await load(db, userId, communityId, drawId);
      return detail(db, draw, userId, member.role);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
export async function setSecretSantaParticipation(
  userId: string,
  communityId: string,
  drawId: string,
  participating: boolean,
) {
  return mutation(userId, communityId, drawId, async (db, draw, role) => {
    // Deadline is checked AFTER acquiring the same lock used by drawing and leaving.
    if (draw.drawnAt || new Date() >= draw.registrationClosesAt)
      throw new AppError(
        "As inscrições deste amigo secreto estão encerradas.",
        409,
        "REGISTRATION_CLOSED",
      );
    if (participating) {
      const mine = draw.participants.find((person) => person.userId === userId);
      if (!mine && eligible(draw).length >= MAX_SECRET_SANTA_PARTICIPANTS)
        throw new AppError(
          "O amigo secreto atingiu o limite de participantes.",
          409,
          "PARTICIPANT_LIMIT",
        );
      const member = await membership(db, userId, communityId);
      const name = member.displayName || member.user.name;
      await db.secretSantaParticipant.upsert({
        where: { drawId_userId: { drawId, userId } },
        create: { drawId, userId, name },
        update: { name },
      });
    } else {
      await db.secretSantaParticipant.deleteMany({ where: { drawId, userId } });
    }
    return detail(db, (await load(db, userId, communityId, drawId)).draw, userId, role);
  });
}
export async function drawSecretSanta(userId: string, communityId: string, drawId: string) {
  return mutation(userId, communityId, drawId, async (db, draw, role) => {
    if (draw.createdById !== userId && !isAdmin(role))
      throw new AppError(
        "Apenas quem criou ou um administrador pode realizar o sorteio.",
        403,
        "FORBIDDEN",
      );
    if (draw.drawnAt) return detail(db, draw, userId, role);
    if (new Date() < draw.registrationClosesAt)
      throw new AppError(
        "Aguarde o prazo de inscrição terminar para sortear.",
        409,
        "REGISTRATION_OPEN",
      );
    // Keep eligibility stable while this transaction assigns the registered current members.
    await db.$queryRaw`SELECT "userId" FROM "CommunityMember" WHERE "communityId" = ${communityId}::uuid AND "userId" IN (SELECT "userId" FROM "SecretSantaParticipant" WHERE "drawId" = ${drawId}::uuid) FOR SHARE`;
    const fresh = (await load(db, userId, communityId, drawId)).draw;
    const people = eligible(fresh);
    const pairs = generateSecretSantaAssignments(people.map((person) => person.id));
    const included = new Set(people.map((person) => person.id));
    const excluded = fresh.participants.filter((person) => !included.has(person.id));
    if (excluded.length)
      await db.secretSantaParticipant.deleteMany({
        where: { drawId, id: { in: excluded.map((p) => p.id) } },
      });
    for (const person of people) {
      const name = currentName(person);
      if (name !== person.name)
        await db.secretSantaParticipant.update({ where: { id: person.id }, data: { name } });
    }
    await db.secretSantaAssignment.createMany({ data: pairs.map((pair) => ({ ...pair, drawId })) });
    await db.secretSantaDraw.update({ where: { id: drawId }, data: { drawnAt: new Date() } });
    return detail(db, (await load(db, userId, communityId, drawId)).draw, userId, role);
  });
}
export async function revealSecretSanta(
  userId: string,
  communityId: string,
  drawId: string,
): Promise<SecretSantaPair[]> {
  return prisma.$transaction(
    async (db) => {
      const { draw, member } = await load(db, userId, communityId, drawId);
      if (!isAdmin(member.role))
        throw new AppError(
          "Apenas administradores podem consultar a lista completa.",
          403,
          "FORBIDDEN",
        );
      if (!draw.drawnAt)
        throw new AppError("Este amigo secreto ainda não foi sorteado.", 409, "NOT_DRAWN");
      // Full assignments exist ONLY in this explicit, privileged read path.
      return db.secretSantaAssignment.findMany({
        where: { drawId },
        orderBy: { giverId: "asc" },
        select: {
          giver: { select: { id: true, name: true } },
          recipient: { select: { id: true, name: true } },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}

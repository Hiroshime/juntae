import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db/prisma";
import {
  createSecretSanta,
  drawSecretSanta,
  getSecretSanta,
  listSecretSantas,
  revealSecretSanta,
  setSecretSantaParticipation,
} from "@/server/services/secret-santa-service";
import {
  GET as listRoute,
  POST as createRoute,
} from "@/app/api/communities/[communityId]/secret-santas/route";
import { GET as detailRoute } from "@/app/api/communities/[communityId]/secret-santas/[drawId]/route";
import { PUT as participationRoute } from "@/app/api/communities/[communityId]/secret-santas/[drawId]/participation/route";
import { POST as drawRoute } from "@/app/api/communities/[communityId]/secret-santas/[drawId]/draw/route";
import { POST as revealRoute } from "@/app/api/communities/[communityId]/secret-santas/[drawId]/reveal/route";

const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/server/authorization", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/server/authorization")>();
  return {
    ...original,
    requireAuthenticatedUser: async () => {
      if (!session.userId)
        throw new original.AuthorizationError("É necessário estar autenticado.", 401);
      return { id: session.userId };
    },
  };
});

const newRequest = (method = "GET", body?: unknown, origin?: string) =>
  new Request("http://localhost/test", {
    method,
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(origin ? { origin } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const assertPrivate = (response: Response) => {
  expect(response.headers.get("cache-control")).toContain("private");
  expect(response.headers.get("cache-control")).toContain("no-store");
};
const assertNoGlobalPairs = (value: unknown) => {
  const json = JSON.stringify(value);
  for (const field of [
    "assignments",
    "pairs",
    "giverId",
    "recipientId",
    "resultJson",
    "inputSnapshot",
  ]) {
    expect(json).not.toContain(`"${field}"`);
  }
};

describe.sequential("amigo secreto: persistência, privacidade e concorrência", () => {
  const suffix = randomUUID();
  let owner = "",
    admin = "",
    creator = "",
    member = "",
    outsider = "",
    communityId = "",
    foreignId = "";
  const future = () => new Date(Date.now() + 86_400_000).toISOString();
  const create = (userId = creator, registrationClosesAt = future()) =>
    createSecretSanta(userId, communityId, {
      title: "Amigo secreto de Natal",
      description: "Presentes entre amigos",
      registrationClosesAt,
      timezone: "America/Sao_Paulo",
    });
  const enroll = async (drawId: string, userIds = [creator, member, owner]) => {
    for (const userId of userIds)
      await setSecretSantaParticipation(userId, communityId, drawId, true);
  };
  const close = (drawId: string) =>
    prisma.secretSantaDraw.update({
      where: { id: drawId },
      data: { registrationClosesAt: new Date(Date.now() - 1000) },
    });
  const context = (drawId: string, scope = communityId) => ({
    params: Promise.resolve({ communityId: scope, drawId }),
  });

  beforeAll(async () => {
    const users = await Promise.all(
      ["Organizadora", "Administradora", "Criador", "Participante", "Externo"].map((name) =>
        prisma.user.create({
          data: {
            name,
            email: `secret-santa-${name}-${suffix}@test.local`,
            passwordHash: "unused",
          },
        }),
      ),
    );
    [owner, admin, creator, member, outsider] = users.map((user) => user.id);
    communityId = (
      await prisma.community.create({
        data: {
          name: "Troca de presentes",
          slug: `secret-santa-${suffix}`,
          createdById: owner,
          members: {
            create: [
              { userId: owner, role: "OWNER" },
              { userId: admin, role: "ADMIN" },
              { userId: creator },
              { userId: member },
            ],
          },
        },
      })
    ).id;
    foreignId = (
      await prisma.community.create({
        data: {
          name: "Outra comunidade",
          slug: `secret-santa-other-${suffix}`,
          createdById: outsider,
          members: { create: { userId: outsider, role: "OWNER" } },
        },
      })
    ).id;
  });
  beforeEach(async () => {
    session.userId = owner;
    await prisma.secretSantaDraw.deleteMany({
      where: { communityId: { in: [communityId, foreignId] } },
    });
  });
  afterAll(async () => {
    await prisma.community.deleteMany({ where: { id: { in: [communityId, foreignId] } } });
    await prisma.user.deleteMany({
      where: { id: { in: [owner, admin, creator, member, outsider] } },
    });
  });

  it("cria uma inscrição por pessoa e preserva a saída enquanto as inscrições estão abertas", async () => {
    const draw = await create();
    expect(draw).toMatchObject({ status: "OPEN", participating: false, participantCount: 0 });
    expect(
      (await setSecretSantaParticipation(member, communityId, draw.id, true)).participating,
    ).toBe(true);
    await Promise.all(
      Array.from({ length: 4 }, () =>
        setSecretSantaParticipation(member, communityId, draw.id, true),
      ),
    );
    expect(await prisma.secretSantaParticipant.count({ where: { drawId: draw.id } })).toBe(1);
    expect((await getSecretSanta(creator, communityId, draw.id)).participantCount).toBe(1);
    await setSecretSantaParticipation(member, communityId, draw.id, false);
    expect((await getSecretSanta(member, communityId, draw.id)).participating).toBe(false);
    expect(await prisma.secretSantaParticipant.count({ where: { drawId: draw.id } })).toBe(0);
  });

  it("recusa prazos inválidos, título vazio e fuso desconhecido na criação", async () => {
    const base = { title: "Natal", registrationClosesAt: future(), timezone: "America/Sao_Paulo" };
    for (const input of [
      { ...base, registrationClosesAt: new Date(Date.now() - 1000).toISOString() },
      { ...base, registrationClosesAt: "não é data" },
      { ...base, title: " " },
      { ...base, timezone: "Fuso/Inexistente" },
    ])
      await expect(createSecretSanta(creator, communityId, input)).rejects.toMatchObject({
        status: 400,
      });
  });

  it("bloqueia entrada e saída no prazo exato, inclusive requisição iniciada com tela desatualizada", async () => {
    const draw = await create();
    await enroll(draw.id, [creator, member]);
    const now = new Date();
    await prisma.secretSantaDraw.update({
      where: { id: draw.id },
      data: { registrationClosesAt: now },
    });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    try {
      await expect(
        setSecretSantaParticipation(owner, communityId, draw.id, true),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        setSecretSantaParticipation(member, communityId, draw.id, false),
      ).rejects.toMatchObject({ status: 409 });
      expect((await getSecretSanta(creator, communityId, draw.id)).status).toBe("READY");
    } finally {
      vi.useRealTimers();
    }
    expect(await prisma.secretSantaParticipant.count({ where: { drawId: draw.id } })).toBe(2);
  });

  it("reconfere o prazo depois de aguardar a trava da inscrição", async () => {
    const draw = await create(creator, new Date(Date.now() + 800).toISOString());
    let unlock!: () => void;
    let locked!: () => void;
    const acquired = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const release = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const holder = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "SecretSantaDraw" WHERE "id"=${draw.id}::uuid FOR UPDATE`;
      locked();
      await release;
    });
    await acquired;
    const joining = setSecretSantaParticipation(member, communityId, draw.id, true).then(
      () => ({ ok: true }),
      (error: unknown) => ({ ok: false, error }),
    );
    await new Promise((resolve) => setTimeout(resolve, 1000));
    unlock();
    await holder;
    const result = await joining;
    expect(result).toMatchObject({ ok: false, error: { status: 409 } });
    expect(await prisma.secretSantaParticipant.count({ where: { drawId: draw.id } })).toBe(0);
  });

  it("exige encerramento e pelo menos duas pessoas, e permite sortear ao criador e administradores", async () => {
    const early = await create();
    await enroll(early.id);
    await expect(drawSecretSanta(creator, communityId, early.id)).rejects.toMatchObject({
      status: 409,
    });
    for (const actor of [creator, owner, admin]) {
      const draw = await create();
      await enroll(draw.id, [creator]);
      await close(draw.id);
      await expect(drawSecretSanta(actor, communityId, draw.id)).rejects.toMatchObject({
        status: 409,
      });
      // The database fixture adds the second person after closure solely to exercise the minimum.
      await prisma.secretSantaParticipant.create({
        data: { drawId: draw.id, userId: member, name: "Participante" },
      });
      expect((await drawSecretSanta(actor, communityId, draw.id)).status).toBe("DRAWN");
    }
  });

  it("nega sorteio de membro comum, isolamento cruzado e acesso de quem não participa", async () => {
    const draw = await create();
    await enroll(draw.id);
    await close(draw.id);
    await expect(drawSecretSanta(member, communityId, draw.id)).rejects.toMatchObject({
      status: 403,
    });
    for (const action of [getSecretSanta, drawSecretSanta, revealSecretSanta]) {
      await expect(action(outsider, communityId, draw.id)).rejects.toMatchObject({ status: 404 });
      await expect(action(outsider, foreignId, draw.id)).rejects.toMatchObject({ status: 404 });
    }
    await expect(
      createSecretSanta(outsider, communityId, {
        title: "Intruso",
        registrationClosesAt: future(),
        timezone: "UTC",
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(listSecretSantas(outsider, communityId, {})).rejects.toMatchObject({
      status: 404,
    });
  });

  it("sorteio repetido e concorrente mantém o mesmo mapeamento completo, sem autoatribuição", async () => {
    const draw = await create();
    await enroll(draw.id, [creator, member, owner, admin]);
    await close(draw.id);
    await Promise.all(
      [creator, owner, admin, creator].map((actor) => drawSecretSanta(actor, communityId, draw.id)),
    );
    const before = await revealSecretSanta(owner, communityId, draw.id);
    expect(before).toHaveLength(4);
    expect(new Set(before.map((pair) => pair.giver.id)).size).toBe(4);
    expect(new Set(before.map((pair) => pair.recipient.id)).size).toBe(4);
    expect(before.every((pair) => pair.giver.id !== pair.recipient.id)).toBe(true);
    await drawSecretSanta(creator, communityId, draw.id);
    expect(await revealSecretSanta(owner, communityId, draw.id)).toEqual(before);
    await expect(
      setSecretSantaParticipation(member, communityId, draw.id, false),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("entrega só o destinatário do usuário e nunca inclui pares completos em detalhe ou listagem", async () => {
    const draw = await create();
    await enroll(draw.id);
    await close(draw.id);
    await drawSecretSanta(creator, communityId, draw.id);
    const pairs = await revealSecretSanta(owner, communityId, draw.id);
    const participants = await prisma.secretSantaParticipant.findMany({
      where: { drawId: draw.id },
    });
    for (const actor of [creator, member, owner, admin]) {
      const detail = await getSecretSanta(actor, communityId, draw.id);
      assertNoGlobalPairs(detail);
      const mine = participants.find((person) => person.userId === actor);
      expect(detail.myRecipient).toEqual(
        mine ? pairs.find((pair) => pair.giver.id === mine.id)!.recipient : null,
      );
      expect(
        detail.participants.every((person) => Object.keys(person).sort().join(",") === "id,name"),
      ).toBe(true);
      const list = await listSecretSantas(actor, communityId, {});
      assertNoGlobalPairs(list);
      expect(JSON.stringify(list)).not.toContain("myRecipient");
    }
    await expect(revealSecretSanta(creator, communityId, draw.id)).rejects.toMatchObject({
      status: 403,
    });
    await expect(revealSecretSanta(member, communityId, draw.id)).rejects.toMatchObject({
      status: 403,
    });
    expect(await revealSecretSanta(admin, communityId, draw.id)).toEqual(pairs);
    await prisma.communityMember.update({
      where: { communityId_userId: { communityId, userId: admin } },
      data: { role: "MEMBER" },
    });
    try {
      await expect(revealSecretSanta(admin, communityId, draw.id)).rejects.toMatchObject({
        status: 403,
      });
      expect((await getSecretSanta(admin, communityId, draw.id)).canReveal).toBe(false);
    } finally {
      await prisma.communityMember.update({
        where: { communityId_userId: { communityId, userId: admin } },
        data: { role: "ADMIN" },
      });
    }
  });

  it("exclui quem saiu antes do sorteio e mantém snapshots e pares após saída ou exclusão da conta", async () => {
    const departed = await prisma.user.create({
      data: {
        name: "Nome preservado",
        email: `santa-departed-${suffix}@test.local`,
        passwordHash: "unused",
      },
    });
    try {
      await prisma.communityMember.create({ data: { communityId, userId: departed.id } });
      const early = await create();
      await enroll(early.id, [creator, member, departed.id]);
      await prisma.communityMember.delete({
        where: { communityId_userId: { communityId, userId: departed.id } },
      });
      expect((await getSecretSanta(creator, communityId, early.id)).participantCount).toBe(2);
      await close(early.id);
      await drawSecretSanta(creator, communityId, early.id);
      expect(await revealSecretSanta(owner, communityId, early.id)).toHaveLength(2);
      await prisma.communityMember.create({ data: { communityId, userId: departed.id } });
      const stable = await create();
      await enroll(stable.id, [creator, member, departed.id]);
      await close(stable.id);
      await drawSecretSanta(creator, communityId, stable.id);
      const before = await revealSecretSanta(owner, communityId, stable.id);
      await prisma.communityMember.update({
        where: { communityId_userId: { communityId, userId: departed.id } },
        data: { displayName: "Nome alterado" },
      });
      expect(await revealSecretSanta(owner, communityId, stable.id)).toEqual(before);
      await prisma.communityMember.delete({
        where: { communityId_userId: { communityId, userId: departed.id } },
      });
      await expect(getSecretSanta(departed.id, communityId, stable.id)).rejects.toMatchObject({
        status: 404,
      });
      expect(await revealSecretSanta(owner, communityId, stable.id)).toEqual(before);
      await prisma.user.delete({ where: { id: departed.id } });
      expect(await revealSecretSanta(owner, communityId, stable.id)).toEqual(before);
      expect(
        (
          await prisma.secretSantaParticipant.findFirstOrThrow({
            where: { drawId: stable.id, name: "Nome preservado" },
          })
        ).userId,
      ).toBeNull();
    } finally {
      await prisma.user.deleteMany({ where: { id: departed.id } });
    }
  });

  it("o banco rejeita inscrição repetida, autoatribuição, remetente/destinatário repetidos e pares de outro sorteio", async () => {
    const draw = await create();
    const other = await create();
    await enroll(draw.id);
    await enroll(other.id, [creator, member]);
    const people = await prisma.secretSantaParticipant.findMany({
      where: { drawId: draw.id },
      orderBy: { id: "asc" },
    });
    const foreign = await prisma.secretSantaParticipant.findFirstOrThrow({
      where: { drawId: other.id },
    });
    await expect(
      prisma.secretSantaParticipant.create({
        data: { drawId: draw.id, userId: creator, name: "Repetido" },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      prisma.secretSantaAssignment.create({
        data: { drawId: draw.id, giverId: people[0].id, recipientId: people[0].id },
      }),
    ).rejects.toThrow();
    await prisma.secretSantaAssignment.create({
      data: { drawId: draw.id, giverId: people[0].id, recipientId: people[1].id },
    });
    await expect(
      prisma.secretSantaAssignment.create({
        data: { drawId: draw.id, giverId: people[0].id, recipientId: people[2].id },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      prisma.secretSantaAssignment.create({
        data: { drawId: draw.id, giverId: people[2].id, recipientId: people[1].id },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      prisma.secretSantaAssignment.create({
        data: { drawId: draw.id, giverId: people[1].id, recipientId: foreign.id },
      }),
    ).rejects.toMatchObject({ code: "P2003" });
    expect(await prisma.secretSantaAssignment.count({ where: { drawId: draw.id } })).toBe(1);
  });

  it("protege todas as rotas por sessão e desabilita cache inclusive nos erros", async () => {
    const draw = await create();
    const calls = () => [
      listRoute(newRequest(), { params: Promise.resolve({ communityId }) }),
      createRoute(
        newRequest("POST", { title: "Natal", registrationClosesAt: future(), timezone: "UTC" }),
        { params: Promise.resolve({ communityId }) },
      ),
      detailRoute(newRequest(), context(draw.id)),
      participationRoute(newRequest("PUT", { participating: true }), context(draw.id)),
      drawRoute(newRequest("POST"), context(draw.id)),
      revealRoute(newRequest("POST", { confirmed: true }), context(draw.id)),
    ];
    session.userId = null;
    for (const response of await Promise.all(calls())) {
      expect(response.status).toBe(401);
      assertPrivate(response);
    }
    session.userId = creator;
    const response = await detailRoute(newRequest(), context(draw.id));
    expect(response.status).toBe(200);
    assertPrivate(response);
    assertNoGlobalPairs(await response.json());
  });

  it("valida UUIDs, origem das mutações e inscrição própria sem aceitar userId adulterado", async () => {
    const draw = await create();
    session.userId = member;
    const invalid = await detailRoute(newRequest(), context("invalid"));
    expect(invalid.status).toBe(400);
    assertPrivate(invalid);
    for (const response of await Promise.all([
      createRoute(newRequest("POST", {}, "https://evil.test"), {
        params: Promise.resolve({ communityId }),
      }),
      participationRoute(
        newRequest("PUT", { participating: true }, "https://evil.test"),
        context(draw.id),
      ),
      drawRoute(newRequest("POST", undefined, "https://evil.test"), context(draw.id)),
      revealRoute(newRequest("POST", { confirmed: true }, "https://evil.test"), context(draw.id)),
    ])) {
      expect(response.status).toBe(403);
      assertPrivate(response);
    }
    const tampered = await participationRoute(
      newRequest("PUT", { participating: true, userId: owner }),
      context(draw.id),
    );
    expect(tampered.status).toBe(400);
    expect(await prisma.secretSantaParticipant.count({ where: { drawId: draw.id } })).toBe(0);
    expect(
      (await participationRoute(newRequest("PUT", { participating: true }), context(draw.id)))
        .status,
    ).toBe(200);
    expect(
      (await prisma.secretSantaParticipant.findFirstOrThrow({ where: { drawId: draw.id } })).userId,
    ).toBe(member);
  });

  it("exige confirmação explícita e privilégio administrativo para revelar, sem permitir selecionar outro usuário no GET", async () => {
    const draw = await create();
    await enroll(draw.id);
    await close(draw.id);
    await drawSecretSanta(creator, communityId, draw.id);
    session.userId = owner;
    for (const body of [{}, { confirmed: false }]) {
      const response = await revealRoute(newRequest("POST", body), context(draw.id));
      expect(response.status).toBe(400);
      assertPrivate(response);
    }
    session.userId = creator;
    expect(
      (await revealRoute(newRequest("POST", { confirmed: true }), context(draw.id))).status,
    ).toBe(403);
    const injected = await detailRoute(
      new Request(`http://localhost/test?userId=${member}`),
      context(draw.id),
    );
    const own = await getSecretSanta(creator, communityId, draw.id);
    expect((await injected.json()).draw.myRecipient).toEqual(own.myRecipient);
    session.userId = admin;
    const response = await revealRoute(newRequest("POST", { confirmed: true }), context(draw.id));
    expect(response.status).toBe(200);
    assertPrivate(response);
    expect((await response.json()).pairs).toHaveLength(3);
  });
});

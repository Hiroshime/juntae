import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { createPollSchema } from "@/lib/validation/poll";
import {
  createPoll,
  getPoll,
  castVote,
  closePoll,
  updatePoll,
  importPollOptionsTxt,
} from "@/server/services/poll-service";
import { POST } from "@/app/api/communities/[communityId]/polls/[pollId]/options/import/route";
const session = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/server/authorization", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/server/authorization")>();
  return {
    ...original,
    requireAuthenticatedUser: async () => {
      if (!session.userId) throw new original.AuthorizationError("Sessão necessária.", 401);
      return { id: session.userId };
    },
  };
});
const encode = (s: string) => new TextEncoder().encode(s);

describe("importação TXT em votações publicadas", () => {
  const suffix = randomUUID();
  let owner = "",
    member = "",
    admin = "",
    outsider = "",
    communityId = "",
    foreignId = "";
  const simple = (extra = {}) =>
    createPoll(
      owner,
      communityId,
      createPollSchema.parse({
        title: "Almoço",
        description: "",
        type: "SINGLE_CHOICE",
        options: ["Churrasco", "Macarrão"],
        closesAt: null,
        ...extra,
      }),
    );
  const importTxt = (pollId: string, text: string, actor = owner, questionId?: string) =>
    importPollOptionsTxt(actor, communityId, pollId, encode(text), "opcoes.txt", questionId);
  beforeAll(async () => {
    const users = await Promise.all(
      ["owner", "member", "admin", "outsider"].map((name) =>
        prisma.user.create({
          data: { name, email: `poll-txt-${name}-${suffix}@test.local`, passwordHash: "unused" },
        }),
      ),
    );
    [owner, member, admin, outsider] = users.map((u) => u.id);
    communityId = (
      await prisma.community.create({
        data: {
          name: "TXT",
          slug: `poll-txt-${suffix}`,
          createdById: owner,
          members: {
            create: [
              { userId: owner, role: "OWNER" },
              { userId: member },
              { userId: admin, role: "ADMIN" },
            ],
          },
        },
      })
    ).id;
    foreignId = (
      await prisma.community.create({
        data: {
          name: "Outra",
          slug: `poll-txt-foreign-${suffix}`,
          createdById: outsider,
          members: { create: { userId: outsider, role: "OWNER" } },
        },
      })
    ).id;
  });
  afterAll(async () => {
    await prisma.community.deleteMany({ where: { id: { in: [communityId, foreignId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [owner, member, admin, outsider] } } });
  });
  it("acrescenta em ordem e preserva IDs, fotos e votos anteriores", async () => {
    const poll = await simple();
    const before = await getPoll(member, communityId, poll.id);
    await castVote(member, communityId, poll.id, [before.options[0].id]);
    await prisma.pollOptionImage.create({
      data: {
        optionId: before.options[0].id,
        originalName: "foto.png",
        contentType: "image/png",
        sizeBytes: 1,
        data: Buffer.from([1]),
        sortOrder: 0,
      },
    });
    expect(await importTxt(poll.id, "# novas\nYakisoba\nPizza")).toEqual({ importedCount: 2 });
    const after = await getPoll(member, communityId, poll.id);
    expect(after.options.map((o) => o.label)).toEqual([
      "Churrasco",
      "Macarrão",
      "Yakisoba",
      "Pizza",
    ]);
    expect(after.myOptionIds).toEqual([before.options[0].id]);
    expect(after.options[0].images).toHaveLength(1);
    expect(after.options[0].id).toBe(before.options[0].id);
    expect(after.totalVoters).toBe(1);
  });
  it("é tudo ou nada em duplicata existente e ao ultrapassar o limite", async () => {
    const poll = await simple();
    await expect(importTxt(poll.id, "Yakisoba\n churrasco ")).rejects.toMatchObject({
      code: "DUPLICATE_OPTION",
    });
    expect((await getPoll(owner, communityId, poll.id)).options).toHaveLength(2);
    await expect(
      importTxt(poll.id, Array.from({ length: 19 }, (_, i) => `Nova ${i}`).join("\n")),
    ).rejects.toMatchObject({ code: "TOO_MANY_OPTIONS" });
    expect((await getPoll(owner, communityId, poll.id)).options).toHaveLength(2);
  });
  it("nega membro sem permissão, permite administrador e obedece à ativação/desativação", async () => {
    const poll = await simple();
    await expect(importTxt(poll.id, "Yakisoba", member)).rejects.toMatchObject({ status: 403 });
    await importTxt(poll.id, "Pizza", admin);
    await updatePoll(owner, communityId, poll.id, {
      title: "Almoço",
      description: null,
      closesAt: null,
      allowVoteChange: true,
      allowMemberOptions: true,
    });
    await importTxt(poll.id, "Yakisoba", member);
    await updatePoll(owner, communityId, poll.id, {
      title: "Almoço",
      description: null,
      closesAt: null,
      allowVoteChange: true,
      allowMemberOptions: false,
    });
    await expect(importTxt(poll.id, "Arroz", member)).rejects.toMatchObject({ status: 403 });
    await expect(importTxt(poll.id, "Arroz", outsider)).rejects.toMatchObject({ status: 404 });
    await expect(
      importPollOptionsTxt(outsider, foreignId, poll.id, encode("Arroz"), "options.txt"),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("mantém cada pergunta independente e recusa pergunta de outra votação", async () => {
    const grouped = () =>
      simple({
        type: "GROUPED",
        questions: [
          { title: "Almoço", type: "SINGLE_CHOICE", options: ["Churrasco", "Macarrão"] },
          { title: "Jantar", type: "MULTIPLE_CHOICE", options: ["Pizza", "Cachorro-quente"] },
        ],
      });
    const poll = await grouped();
    const other = await grouped();
    const before = await getPoll(owner, communityId, poll.id);
    const q = before.questions[0].id;
    await importTxt(poll.id, "Pizza\nYakisoba", owner, q);
    const after = await getPoll(owner, communityId, poll.id);
    expect(after.options.filter((o) => o.questionId === q)).toHaveLength(4);
    expect(after.options.filter((o) => o.questionId === before.questions[1].id)).toHaveLength(2);
    await expect(importTxt(poll.id, "Arroz")).rejects.toMatchObject({ code: "INVALID_QUESTION" });
    const foreignQuestion = (await getPoll(owner, communityId, other.id)).questions[0].id;
    await expect(importTxt(poll.id, "Arroz", owner, foreignQuestion)).rejects.toMatchObject({
      code: "INVALID_QUESTION",
    });
  });
  it("valida datas no fuso e reverte o lote quando uma data está fora do intervalo", async () => {
    const poll = await simple({
      type: "DATE_OPTIONS",
      dates: ["2030-01-01", "2030-01-02"],
      timezone: "America/Sao_Paulo",
    });
    await importTxt(poll.id, "2030-01-03\n2030-01-04");
    await expect(importTxt(poll.id, "2030-01-05\n2032-01-01")).rejects.toMatchObject({
      code: "INVALID_OPTION_DATE",
    });
    await expect(importTxt(poll.id, "2020-01-01")).rejects.toMatchObject({
      code: "INVALID_OPTION_DATE",
    });
    const after = await getPoll(owner, communityId, poll.id);
    expect(after.options.map((o) => o.dateValue)).toEqual([
      "2030-01-01",
      "2030-01-02",
      "2030-01-03",
      "2030-01-04",
    ]);
  });
  it("bloqueia encerramento manual e prazo expirado inclusive para administradores", async () => {
    const poll = await simple();
    await closePoll(owner, communityId, poll.id);
    await expect(importTxt(poll.id, "Pizza", admin)).rejects.toMatchObject({ code: "POLL_CLOSED" });
    const expired = await simple();
    await prisma.poll.update({
      where: { id: expired.id },
      data: { createdAt: new Date(Date.now() - 86_400_000), closesAt: new Date(Date.now() - 1000) },
    });
    await expect(importTxt(expired.id, "Pizza")).rejects.toMatchObject({ code: "POLL_CLOSED" });
  });
  it("coordena lotes concorrentes sem ultrapassar 20 opções ou importar parcialmente", async () => {
    const poll = await simple({ options: Array.from({ length: 18 }, (_, i) => `Opção ${i}`) });
    const results = await Promise.allSettled([
      importTxt(poll.id, "Nova A\nNova B"),
      importTxt(poll.id, "Nova C\nNova D"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const options = (await getPoll(owner, communityId, poll.id)).options;
    expect(options).toHaveLength(20);
    const added = options.slice(18).map((o) => o.label);
    expect([JSON.stringify(["Nova A", "Nova B"]), JSON.stringify(["Nova C", "Nova D"])]).toContain(
      JSON.stringify(added),
    );
  });
  it("a API exige sessão e origem, valida multipart/arquivo/IDs e persiste o TXT válido", async () => {
    const poll = await simple();
    const context = { params: Promise.resolve({ communityId, pollId: poll.id }) };
    const request = (
      data = encode("Yakisoba"),
      name = "opcoes.txt",
      origin = "http://localhost",
    ) => {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(data)], name, { type: "text/plain" }));
      return new Request("http://localhost/api/import", {
        method: "POST",
        headers: { origin },
        body: form,
      });
    };
    session.userId = null;
    expect((await POST(request(), context)).status).toBe(401);
    session.userId = owner;
    expect((await POST(request(undefined, undefined, "http://outro.site"), context)).status).toBe(
      403,
    );
    expect(
      (await POST(request(), { params: Promise.resolve({ communityId, pollId: "invalid" }) }))
        .status,
    ).toBe(400);
    expect((await POST(request(encode("Pizza"), "arquivo.csv"), context)).status).toBe(400);
    expect((await POST(request(new Uint8Array(65537)), context)).status).toBe(400);
    expect((await POST(request(new Uint8Array([0xff, 0xfe])), context)).status).toBe(400);
    expect((await POST(request(new Uint8Array(1024 * 1024 + 1)), context)).status).toBe(413);
    const multiple = new FormData();
    multiple.append("file", new File(["Pizza"], "one.txt"));
    multiple.append("file", new File(["Arroz"], "two.txt"));
    expect(
      (
        await POST(
          new Request("http://localhost/api/import", { method: "POST", body: multiple }),
          context,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await POST(
          new Request("http://localhost/api/import", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}",
          }),
          context,
        )
      ).status,
    ).toBe(415);
    const response = await POST(request(), context);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ importedCount: 1 });
    expect((await getPoll(owner, communityId, poll.id)).options.at(-1)?.label).toBe("Yakisoba");
  });
});

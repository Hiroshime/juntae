import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { prisma } from "@/lib/db/prisma";
import { accountReportSections } from "@/server/reports/builders";
import { loadCommunityReport } from "@/server/reports/service";
import { reportPdfRoute } from "@/server/reports/route";
import { getCostShare, setCostShareStatus } from "@/server/services/cost-share-service";
import { getEventAccount, changeEventAccount } from "@/server/services/event-account-service";
import { POST as completeEventRoute } from "@/app/api/communities/[communityId]/events/[eventId]/complete/route";
import { GET as listPdf } from "@/app/api/communities/[communityId]/packing-lists/[listId]/pdf/route";
import { GET as sharePdf } from "@/app/api/communities/[communityId]/cost-shares/[costShareId]/pdf/route";
import { GET as eventPdf } from "@/app/api/communities/[communityId]/events/[eventId]/pdf/route";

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
const text = (value: unknown) => JSON.stringify(value);
const request = new Request("http://localhost/test");

describe("exportação privada de PDFs", () => {
  const suffix = randomUUID();
  let owner = "",
    member = "",
    outsider = "",
    communityId = "",
    foreignId = "";
  const event = (extra = {}) =>
    prisma.event.create({
      data: {
        communityId,
        createdById: owner,
        title: "Chácara do fim de semana",
        startsAt: new Date("2026-11-20T18:00:00Z"),
        endsAt: new Date("2026-11-22T15:00:00Z"),
        ...extra,
      },
    });
  const list = (extra = {}) =>
    prisma.packingList.create({
      data: { communityId, createdById: owner, title: "Café da manhã", ...extra },
    });
  const share = (extra = {}) =>
    prisma.costShare.create({
      data: {
        communityId,
        createdById: owner,
        title: "Compras do café",
        participants: { create: [{ userId: owner }, { userId: member }] },
        expenses: {
          create: {
            payerId: owner,
            createdById: owner,
            description: "Pão e café",
            amount: 60,
            purchasedAt: new Date("2026-11-20"),
          },
        },
        ...extra,
      },
    });
  beforeAll(async () => {
    const users = await Promise.all(
      ["Luiz", "Kelvin", "Externo"].map((name) =>
        prisma.user.create({
          data: { name, email: `pdf-${name}-${suffix}@test.local`, passwordHash: "unused" },
        }),
      ),
    );
    [owner, member, outsider] = users.map((u) => u.id);
    communityId = (
      await prisma.community.create({
        data: {
          name: "Turma dos passeios",
          slug: `pdf-${suffix}`,
          createdById: owner,
          members: { create: [{ userId: owner, role: "OWNER" }, { userId: member }] },
        },
      })
    ).id;
    foreignId = (
      await prisma.community.create({
        data: {
          name: "Comunidade privada",
          slug: `pdf-foreign-${suffix}`,
          createdById: outsider,
          members: { create: { userId: outsider, role: "OWNER" } },
        },
      })
    ).id;
  });
  afterAll(async () => {
    await prisma.community.deleteMany({ where: { id: { in: [communityId, foreignId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [owner, member, outsider] } } });
  });
  it("mostra pessoa/casal, contato, quantidades, levado/a levar e itens a combinar", async () => {
    const source = await list({
      closed: true,
      items: {
        create: [
          {
            createdById: owner,
            name: "Leite",
            quantity: "2 litros",
            responsibleUserId: owner,
            responsibleLabel: "Luiz e Ana",
            delivered: true,
            note: "Sem lactose",
          },
          {
            createdById: owner,
            name: "Pão de queijo",
            quantity: "1 kg",
            responsibleUserId: member,
            responsibleLabel: "Luiz e Ana",
          },
          { createdById: owner, name: "Gelo" },
        ],
      },
    });
    const report = await loadCommunityReport(member, communityId, "packing-lists", source.id);
    expect(report.summary[0].title).toBe("Conferência rápida");
    const quick = text(report.summary[0]);
    expect(quick).toContain("Leite (2 litros)");
    expect(quick).toContain("Pão de queijo (1 kg)");
    expect(quick).toContain("Gelo");
    expect(quick).not.toMatch(/Luiz|Ana|Kelvin|levado|a combinar/);
    const summary = report.summary.find((s) => s.title === "Quem leva o quê")!;
    expect(summary.entries).toHaveLength(3);
    expect(summary.entries.filter((e) => e.label === "Luiz e Ana")).toHaveLength(2);
    expect(text(summary)).toContain("Contato: Luiz");
    expect(text(summary)).toContain("Contato: Kelvin");
    expect(text(summary)).toContain("Leite — 2 litros (levado)");
    expect(text(summary)).toContain("Pão de queijo — 1 kg (a levar)");
    expect(text(summary)).toContain("Gelo (a combinar)");
    expect(text(report.details)).toContain("Sem lactose");
    expect(text(report)).not.toContain("@test.local");
  });
  it("nega objetos abertos inclusive acessando a API diretamente e após reabrir", async () => {
    session.userId = owner;
    const l = await list();
    const s = await share();
    const e = await event();
    for (const [kind, id] of [
      ["packing-lists", l.id],
      ["cost-shares", s.id],
      ["events", e.id],
    ] as const) {
      const response = await reportPdfRoute(kind, Promise.resolve({ communityId, id }));
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ code: "REPORT_NOT_CLOSED" });
    }
    await prisma.packingList.update({ where: { id: l.id }, data: { closed: true } });
    expect(
      (await reportPdfRoute("packing-lists", Promise.resolve({ communityId, id: l.id }))).status,
    ).toBe(200);
    await prisma.packingList.update({ where: { id: l.id }, data: { closed: false } });
    expect(
      (await reportPdfRoute("packing-lists", Promise.resolve({ communityId, id: l.id }))).status,
    ).toBe(409);
  });
  it("exige sessão, UUIDs válidos, membership atual e isolamento por comunidade", async () => {
    const l = await list({ closed: true });
    session.userId = null;
    expect(
      (await reportPdfRoute("packing-lists", Promise.resolve({ communityId, id: l.id }))).status,
    ).toBe(401);
    session.userId = owner;
    expect(
      (await reportPdfRoute("packing-lists", Promise.resolve({ communityId, id: "inválido" })))
        .status,
    ).toBe(400);
    const s = await share();
    const e = await event();
    for (const [kind, id] of [
      ["packing-lists", l.id],
      ["cost-shares", s.id],
      ["events", e.id],
    ] as const) {
      expect(
        (await reportPdfRoute(kind, Promise.resolve({ communityId: foreignId, id }))).status,
      ).toBe(404);
      session.userId = outsider;
      expect(
        (await reportPdfRoute(kind, Promise.resolve({ communityId: foreignId, id }))).status,
      ).toBe(404);
      session.userId = owner;
    }
    const former = await prisma.user.create({
      data: { name: "Revogado", email: `pdf-former-${suffix}@test.local`, passwordHash: "unused" },
    });
    try {
      await prisma.communityMember.create({ data: { communityId, userId: former.id } });
      await loadCommunityReport(former.id, communityId, "packing-lists", l.id);
      await prisma.communityMember.delete({
        where: { communityId_userId: { communityId, userId: former.id } },
      });
      await expect(
        loadCommunityReport(former.id, communityId, "packing-lists", l.id),
      ).rejects.toMatchObject({ status: 404 });
    } finally {
      await prisma.user.delete({ where: { id: former.id } });
    }
  });
  it("gera download PDF válido nas três rotas, sem cache e com nome de arquivo seguro", async () => {
    session.userId = member;
    const l = await list({ closed: true, title: 'Café / "especial"' });
    const s = await share();
    await setCostShareStatus(owner, communityId, s.id, "CLOSED");
    const e = await event({ status: "COMPLETED" });
    const responses = [
      await listPdf(request, { params: Promise.resolve({ communityId, listId: l.id }) }),
      await sharePdf(request, { params: Promise.resolve({ communityId, costShareId: s.id }) }),
      await eventPdf(request, { params: Promise.resolve({ communityId, eventId: e.id }) }),
    ];
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("content-disposition")).toMatch(
        /^attachment; filename="[a-zA-Z0-9-]+\.pdf"$/,
      );
      const bytes = new Uint8Array(await response.arrayBuffer());
      expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
      const parsed = await PDFDocument.load(bytes);
      expect(parsed.getPageCount()).toBeGreaterThanOrEqual(2);
    }
  });
  it("preserva cotas e nomes do snapshot do rateio fechado", async () => {
    const s = await share();
    await setCostShareStatus(owner, communityId, s.id, "CLOSED");
    const before = await getCostShare(member, communityId, s.id);
    await prisma.communityMember.update({
      where: { communityId_userId: { communityId, userId: owner } },
      data: { displayName: "Outro nome" },
    });
    try {
      const report = await loadCommunityReport(member, communityId, "cost-shares", s.id);
      expect(text(report.summary)).toContain('"label":"Luiz"');
      expect(text(report.summary)).toContain("30,00");
      expect((await getCostShare(member, communityId, s.id)).calculation).toEqual(
        before.calculation,
      );
      expect(text(report.details)).toContain("não comprova pagamento");
      expect(text(report.details)).toContain("Compras de Luiz");
      expect(text(report.details)).toContain("Total comprado: R$");
      expect(text(report.details)).not.toContain("Outro nome");
    } finally {
      await prisma.communityMember.update({
        where: { communityId_userId: { communityId, userId: owner } },
        data: { displayName: null },
      });
    }
  });
  it("agrupa compras por pessoa com itens, datas e subtotal no rateio e no evento", async () => {
    const e = await event({ status: "COMPLETED" });
    const s = await share({
      eventId: e.id,
      expenses: {
        create: [
          { payerId: owner, description: "Café", amount: 10.1 },
          { payerId: member, description: "Pão", amount: 5.3 },
          { payerId: owner, description: "Leite", amount: 0.2 },
          { payerId: member, description: "Queijo", amount: 4.4 },
        ].map((expense, index) => ({
          ...expense,
          createdById: owner,
          purchasedAt: new Date(`2026-11-${20 + index}`),
        })),
      },
    });
    await setCostShareStatus(owner, communityId, s.id, "CLOSED");
    const reports = await Promise.all([
      loadCommunityReport(member, communityId, "cost-shares", s.id),
      loadCommunityReport(member, communityId, "events", e.id),
    ]);
    for (const report of reports) {
      const buyers = report.details.filter((section) => section.title.includes("Compras de "));
      expect(buyers).toHaveLength(2);
      for (const [name, items, total] of [
        ["Luiz", ["Leite · R$ 0,20", "Café · R$ 10,10"], "10,30"],
        ["Kelvin", ["Queijo · R$ 4,40", "Pão · R$ 5,30"], "9,70"],
      ] as const) {
        const buyer = buyers.find((section) => section.title.endsWith(`Compras de ${name}`))!;
        expect(buyer.entries).toHaveLength(3);
        expect(buyer.entries.slice(0, -1).map((entry) => entry.label.replace(/\s/g, " "))).toEqual(
          items,
        );
        expect(buyer.entries.slice(0, -1).every((entry) => entry.text?.startsWith("Data: "))).toBe(
          true,
        );
        expect(buyer.entries.at(-1)?.label.replace(/\s/g, " ")).toBe(`Total comprado: R$ ${total}`);
      }
      expect(text(report.details)).not.toContain("Pagador:");
      expect(text(report.summary)).toContain("20,00");
    }
  });
  it("mantém compradores homônimos separados e informa rateio sem compras", async () => {
    await prisma.communityMember.updateMany({
      where: { communityId },
      data: { displayName: "Mesmo nome" },
    });
    try {
      const s = await share({
        expenses: {
          create: [owner, member].map((payerId, index) => ({
            payerId,
            createdById: owner,
            description: `Compra ${index + 1}`,
            amount: index + 1,
            purchasedAt: new Date("2026-11-20"),
          })),
        },
      });
      await setCostShareStatus(owner, communityId, s.id, "CLOSED");
      const report = await loadCommunityReport(member, communityId, "cost-shares", s.id);
      const buyers = report.details.filter((section) => section.title === "Compras de Mesmo nome");
      expect(buyers).toHaveLength(2);
      expect(buyers.map((buyer) => buyer.entries[0].label.split(" · ")[0]).sort()).toEqual([
        "Compra 1",
        "Compra 2",
      ]);
      expect(buyers.map((buyer) => buyer.entries.at(-1)?.label.replace(/\s/g, " ")).sort()).toEqual(
        ["Total comprado: R$ 1,00", "Total comprado: R$ 2,00"],
      );
      const empty = await share({ expenses: undefined });
      await setCostShareStatus(owner, communityId, empty.id, "CLOSED");
      const emptyReport = await loadCommunityReport(member, communityId, "cost-shares", empty.id);
      expect(emptyReport.details[0]).toEqual({ title: "Compras por pessoa", entries: [] });
    } finally {
      await prisma.communityMember.updateMany({
        where: { communityId },
        data: { displayName: null },
      });
    }
  });
  it("protege a API de conclusão por sessão, origem, UUIDs, organização e revogação", async () => {
    const e = await event();
    const context = { params: Promise.resolve({ communityId, eventId: e.id }) };
    const post = () => new Request("http://localhost/test", { method: "POST" });
    session.userId = null;
    expect((await completeEventRoute(post(), context)).status).toBe(401);
    session.userId = owner;
    expect(
      (
        await completeEventRoute(
          new Request("http://localhost/test", {
            method: "POST",
            headers: { origin: "https://foreign.test" },
          }),
          context,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await completeEventRoute(post(), {
          params: Promise.resolve({ communityId, eventId: "invalid" }),
        })
      ).status,
    ).toBe(400);
    session.userId = member;
    expect((await completeEventRoute(post(), context)).status).toBe(403);
    session.userId = outsider;
    expect((await completeEventRoute(post(), context)).status).toBe(404);
    expect(
      (
        await completeEventRoute(post(), {
          params: Promise.resolve({ communityId: foreignId, eventId: e.id }),
        })
      ).status,
    ).toBe(404);
    await prisma.communityMember.create({ data: { userId: outsider, communityId, role: "ADMIN" } });
    await prisma.communityMember.delete({
      where: { communityId_userId: { userId: outsider, communityId } },
    });
    expect((await completeEventRoute(post(), context)).status).toBe(404);
    expect((await prisma.event.findUniqueOrThrow({ where: { id: e.id } })).status).toBe(
      "PUBLISHED",
    );
    session.userId = owner;
    const response = await completeEventRoute(post(), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ event: { id: e.id, status: "COMPLETED" } });
  });

  it("libera PDF ao concluir com saldo pendente e permite pagar, reembolsar e fechar depois", async () => {
    const e = await event({
      estimatedCost: 120,
      rsvps: { create: [owner, member].map((userId) => ({ userId, status: "GOING" })) },
    });
    const s = await share({ eventId: e.id });
    const l = await list({ eventId: e.id });
    await changeEventAccount(owner, communityId, e.id, { action: "ENABLE" });
    await changeEventAccount(owner, communityId, e.id, {
      action: "PAYMENT",
      note: "Acerto do evento",
      userId: owner,
      amountCents: 4000,
      direction: "RECEIVED",
      revision: (await getEventAccount(owner, communityId, e.id)).revision,
    });
    const before = await getEventAccount(owner, communityId, e.id);
    session.userId = owner;
    expect(
      (
        await completeEventRoute(new Request("http://localhost/test", { method: "POST" }), {
          params: Promise.resolve({ communityId, eventId: e.id }),
        })
      ).status,
    ).toBe(200);
    const after = await getEventAccount(owner, communityId, e.id);
    expect(after).toEqual(before);
    expect(after.summary).toMatchObject({ pendingCents: 9000, refundableCents: 1000 });
    const report = await loadCommunityReport(member, communityId, "events", e.id);
    expect(text(report)).toContain("Evento concluído");
    expect(text(report)).toContain("Conta aberta — valores provisórios na emissão");
    const pdf = await eventPdf(request, {
      params: Promise.resolve({ communityId, eventId: e.id }),
    });
    expect(pdf.status).toBe(200);
    expect((await PDFDocument.load(await pdf.arrayBuffer())).getPageCount()).toBeGreaterThan(1);
    await expect(
      changeEventAccount(owner, communityId, e.id, { action: "CLOSE", revision: after.revision }),
    ).rejects.toMatchObject({ code: "ACCOUNT_PENDING" });
    for (const [userId, amountCents, direction] of [
      [owner, 1000, "REFUNDED"],
      [member, 9000, "RECEIVED"],
    ] as const) {
      await changeEventAccount(owner, communityId, e.id, {
        action: "PAYMENT",
        note: "Acerto do evento",
        userId,
        amountCents,
        direction,
        revision: (await getEventAccount(owner, communityId, e.id)).revision,
      });
    }
    await changeEventAccount(owner, communityId, e.id, {
      action: "CLOSE",
      revision: (await getEventAccount(owner, communityId, e.id)).revision,
    });
    expect((await getEventAccount(member, communityId, e.id)).closedAt).not.toBeNull();
    expect((await prisma.event.findUniqueOrThrow({ where: { id: e.id } })).status).toBe(
      "COMPLETED",
    );
    expect((await prisma.packingList.findUniqueOrThrow({ where: { id: l.id } })).closed).toBe(
      false,
    );
    expect((await getCostShare(owner, communityId, s.id)).status).toBe("OPEN");
    expect(
      text((await loadCommunityReport(member, communityId, "events", e.id)).summary),
    ).toContain("Conta fechada — valores preservados no fechamento");
  });

  it("explica débitos, abatimentos e resultado no exemplo de Joice, incluindo crédito e quitação", async () => {
    const e = await event({
      status: "COMPLETED",
      estimatedCost: 562.56,
      rsvps: { create: [owner, member].map((userId) => ({ userId, status: "GOING" })) },
    });
    await share({
      eventId: e.id,
      expenses: {
        create: [
          { payerId: owner, amount: 147.04 },
          { payerId: member, amount: 112.64 },
        ].map((expense) => ({
          ...expense,
          description: "Compras do passeio",
          createdById: owner,
          purchasedAt: new Date("2026-11-20"),
        })),
      },
    });
    await changeEventAccount(owner, communityId, e.id, { action: "ENABLE" });
    const payment = async (amountCents: number, direction: "RECEIVED" | "REFUNDED") =>
      changeEventAccount(owner, communityId, e.id, {
        action: "PAYMENT",
        userId: owner,
        amountCents,
        direction,
        note: "Acerto",
        revision: (await getEventAccount(owner, communityId, e.id)).revision,
      });
    await payment(5000, "RECEIVED");
    const original = await getEventAccount(owner, communityId, e.id);
    const report = await loadCommunityReport(member, communityId, "events", e.id);
    const person = report.details
      .find((section) => section.title === "Conta por pessoa")!
      .entries.find((entry) => entry.label === "Luiz")!;
    expect(person.text?.replace(/\u00a0/g, " ")).toBe(
      [
        "Sua parte no custo do evento: + R$ 281,28",
        "Sua parte nas despesas dos rateios: + R$ 129,84",
        "Compras pagas por você nos rateios: − R$ 147,04",
        "Pagamentos realizados à organização: − R$ 50,00",
        "Crédito do Fundão aplicado: − R$ 0,00",
        "Reembolsos já recebidos por você: + R$ 0,00",
      ].join("\n"),
    );
    expect(person.result?.replace(/\u00a0/g, " ")).toBe("Falta pagar: R$ 214,08");
    expect(text(report.summary)).toContain("Falta receber dos participantes");
    expect(text(report.details)).toContain("Pagamento à organização");
    expect(await getEventAccount(owner, communityId, e.id)).toEqual(original);
    const withFundCredit = structuredClone(original);
    const credited = withFundCredit.summary!.people.find((person) => person.id === owner)!;
    credited.fundCreditCents = 1000;
    credited.dueCents -= 1000;
    const creditedEntry = accountReportSections(withFundCredit).details[0].entries.find(
      (entry) => entry.label === "Luiz",
    )!;
    expect(creditedEntry.text?.replace(/\u00a0/g, " ")).toContain(
      "Crédito do Fundão aplicado: − R$ 10,00",
    );
    expect(creditedEntry.result?.replace(/\u00a0/g, " ")).toBe("Falta pagar: R$ 204,08");
    await payment(30000, "RECEIVED");
    const credit = await loadCommunityReport(owner, communityId, "events", e.id);
    expect(text(credit.details).replace(/\u00a0/g, " ")).toContain("Tem a receber: R$ 85,92");
    await payment(8592, "REFUNDED");
    const settled = await loadCommunityReport(owner, communityId, "events", e.id);
    const settledEntry = settled.details
      .find((section) => section.title === "Conta por pessoa")!
      .entries.find((entry) => entry.label === "Luiz")!;
    expect(settledEntry.text?.replace(/\u00a0/g, " ")).toContain(
      "Reembolsos já recebidos por você: + R$ 85,92",
    );
    expect(settledEntry.result).toBe("Quitado — não há valor a pagar ou a receber.");
    expect(text(settled.details)).toContain("Reembolso à pessoa");
  });

  it("usa a conta fechada e não duplica sugestões de transferência em rateios vinculados", async () => {
    const e = await event({
      estimatedCost: 120,
      rsvps: {
        create: [
          { userId: owner, status: "GOING" },
          { userId: member, status: "GOING" },
        ],
      },
    });
    const s = await share({ eventId: e.id });
    await changeEventAccount(owner, communityId, e.id, { action: "ENABLE" });
    for (const [userId, amountCents] of [
      [owner, 3000],
      [member, 9000],
    ] as const) {
      await changeEventAccount(owner, communityId, e.id, {
        action: "PAYMENT",
        userId,
        amountCents,
        direction: "RECEIVED",
        note: "Acerto",
        revision: (await getEventAccount(owner, communityId, e.id)).revision,
      });
    }
    await changeEventAccount(owner, communityId, e.id, {
      action: "CLOSE",
      revision: (await getEventAccount(owner, communityId, e.id)).revision,
    });
    await prisma.event.update({ where: { id: e.id }, data: { estimatedCost: 999 } });
    const report = await loadCommunityReport(member, communityId, "events", e.id);
    expect(text(report.summary)).toContain("Custo do evento: R$");
    expect(text(report.summary)).toContain("120,00");
    expect(text(report.summary)).not.toContain("999,00");
    expect(text(report.details)).toContain("Quitado");
    expect(text(report.details)).toContain("Acerto centralizado na conta do evento");
    expect(text(report.details)).not.toContain("Sugestão de transferência");
    expect(
      report.details.find((s) => s.title === "Histórico de pagamentos e reembolsos")?.entries,
    ).toHaveLength(2);
    expect((await getCostShare(member, communityId, s.id)).status).toBe("OPEN");
  });
  it("inclui todas as listas relacionadas, mesmo além da paginação da tela, e identifica abertas", async () => {
    const e = await event({ status: "COMPLETED" });
    await prisma.packingList.createMany({
      data: Array.from({ length: 21 }, (_, i) => ({
        title: `Lista ${i + 1}`,
        communityId,
        createdById: owner,
        eventId: e.id,
        closed: i !== 20,
      })),
    });
    const report = await loadCommunityReport(member, communityId, "events", e.id);
    expect(report.summary.filter((s) => s.title.endsWith("— Lista de itens"))).toHaveLength(21);
    expect(text(report.summary)).toContain("Lista aberta — situação na emissão");
    expect(text(report.summary)).toContain("Controle de pagamentos desabilitado");
  });
});

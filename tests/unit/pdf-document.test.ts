import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { packingReportSections } from "@/server/reports/builders";
import type { PackingListDetail } from "@/server/services/packing-list-service";
import { renderReportPdf, reportText, type CommunityReport } from "@/server/reports/document";
const report: CommunityReport = {
  title: "Café da manhã — Luiz e Ana",
  category: "Lista de itens",
  community: "Amigos da chácara",
  generatedAt: new Date("2026-11-18T15:00:00Z"),
  summary: [
    {
      title: "Quem leva o quê",
      entries: [{ label: "Luiz e Ana", text: "Café e leite — 2 litros (levado)" }],
    },
  ],
  details: [
    {
      title: "Conta por pessoa",
      entries: [
        {
          label: "Luiz",
          text: "Sua parte no custo do evento: + R$ 50,00",
          result: "Falta pagar: R$ 50,00",
        },
      ],
    },
  ],
};
describe("documentos PDF", () => {
  it("gera A4 legível com fonte incorporada, metadados e páginas separadas", async () => {
    const bytes = await renderReportPdf(report);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getTitle()).toBe(report.title);
    expect(pdf.getAuthor()).toBe("Juntaê");
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 1);
    expect(bytes.toString("latin1")).toContain("/FontFile2");
  });
  it("pagina notas longas e 300 itens sem falhar ou cortar o documento", async () => {
    const pdf = await PDFDocument.load(
      await renderReportPdf({
        ...report,
        details: [
          {
            title: "300 contribuições",
            entries: Array.from({ length: 300 }, (_, i) => ({
              label: `Item ${i + 1}`,
              text: "Observação com acentos e quantidade. ".repeat(20),
            })),
          },
        ],
      }),
    );
    expect(pdf.getPageCount()).toBeGreaterThan(20);
  });
  it("preserva acentos e quebras de linha removendo apenas controles invisíveis", () => {
    expect(reportText("Pão\nCafé\u0000\u0007\t2 litros")).toBe("Pão\nCafé\t2 litros");
  });
});

describe("conferência rápida de itens no PDF", () => {
  function list(items: Array<[string, string | null]>): PackingListDetail {
    return {
      id: "list",
      title: "Café",
      description: null,
      eventId: null,
      event: null,
      closed: true,
      canManage: true,
      items: items.map(([name, quantity], index) => ({
        id: String(index),
        name,
        quantity,
        note: "Observação detalhada",
        responsibleUserId: "owner",
        responsibleLabel: "Luiz e Ana",
        responsibleName: "Luiz",
        responsibleIsMember: true,
        delivered: true,
        mine: true,
        canEdit: true,
      })),
    };
  }
  it("começa com nomes e quantidades e mantém o detalhamento por responsável depois", () => {
    const report = packingReportSections(
      list([
        ["Bolo", "2"],
        ["Leite", "1"],
        ["Frango", null],
      ]),
    );
    expect(report.summary[0]).toEqual({
      title: "Conferência rápida",
      entries: [{ label: "Bolo (2), Leite (1), Frango" }],
    });
    expect(
      report.summary.find((section) => section.title === "Quem leva o quê")?.entries[0].label,
    ).toBe("Luiz e Ana");
    expect(JSON.stringify(report.details)).toContain("Observação detalhada");
  });
  it("preserva contribuições repetidas e quantidades livres sem inventar uma soma", () => {
    const report = packingReportSections(
      list([
        ["Leite", "2 litros"],
        ["Leite", "1 caixa"],
        ["Bolo", "2 fatias"],
      ]),
    );
    expect(report.summary[0].entries[0].label).toBe(
      "Leite (2 litros), Leite (1 caixa), Bolo (2 fatias)",
    );
  });
  it("identifica listas vazias sem inventar itens ou quantidades", () => {
    expect(packingReportSections(list([])).summary[0].entries).toEqual([
      { label: "Nenhum item cadastrado." },
    ]);
  });
});

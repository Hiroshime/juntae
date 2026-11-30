import { join } from "node:path";
import PDFDocument from "pdfkit";

export type ReportEntry = { label: string; text?: string; result?: string };
export type ReportSection = { title: string; entries: ReportEntry[] };
export type CommunityReport = {
  title: string;
  category: string;
  community: string;
  generatedAt: Date;
  summary: ReportSection[];
  details: ReportSection[];
};

// Strip control characters, preserving user text and explicit paragraph breaks.
export function reportText(value: string) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

export async function renderReportPdf(report: CommunityReport): Promise<Buffer> {
  const regular = join(process.cwd(), "assets/fonts/DejaVuSans.ttf");
  const bold = join(process.cwd(), "assets/fonts/DejaVuSans-Bold.ttf");
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 80, bottom: 60, left: 48, right: 48 },
    font: regular,
    bufferPages: true,
    autoFirstPage: false,
    info: { Title: reportText(report.title), Author: "Juntaê", Subject: report.category },
    lang: "pt-BR",
  });
  doc.registerFont("regular", regular).registerFont("bold", bold);
  const result = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    doc.once("error", reject);
  });
  const width = 499;
  const date = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(report.generatedAt);
  function header() {
    doc.font("bold").fontSize(16).fillColor("#215449").text("Juntaê", 48, 28);
    doc
      .font("regular")
      .fontSize(8)
      .fillColor("#526074")
      .text(reportText(report.category), 180, 34, { width: 367, align: "right", lineBreak: false });
    doc.strokeColor("#dbe4e0").moveTo(48, 58).lineTo(547, 58).stroke();
    doc.x = 48;
    doc.y = 80;
  }
  function space(height: number) {
    if (doc.y + height > doc.page.height - 60) doc.addPage();
  }
  function heading(text: string, size = 15) {
    doc.font("bold").fontSize(size);
    space(doc.heightOfString(reportText(text), { width }) + 48);
    doc.fillColor("#215449").text(reportText(text), 48, doc.y, { width });
    doc.moveDown(0.6);
  }
  function sections(items: ReportSection[]) {
    for (const section of items) {
      heading(section.title);
      const entries = section.entries.length ? section.entries : [{ label: "Nenhum registro." }];
      for (const entry of entries) {
        doc.font("bold").fontSize(10);
        const labelHeight = doc.heightOfString(reportText(entry.label), { width, lineGap: 2 });
        let requiredHeight = Math.min(labelHeight + 34, 110);
        if (entry.result) {
          // Keep a person's short account and result together when they fit on one page.
          doc.font("regular").fontSize(9);
          const textHeight = entry.text
            ? doc.heightOfString(reportText(entry.text), { width, lineGap: 3 }) + 3
            : 0;
          doc.font("bold").fontSize(10);
          requiredHeight = Math.min(
            labelHeight + textHeight + doc.heightOfString(reportText(entry.result), { width }) + 30,
            doc.page.height - 140,
          );
        }
        space(requiredHeight);
        doc.fillColor("#24342f").text(reportText(entry.label), 48, doc.y, { width, lineGap: 2 });
        if (entry.text) {
          doc
            .font("regular")
            .fontSize(9)
            .fillColor("#43544d")
            .text(reportText(entry.text), 48, doc.y + 3, { width, lineGap: 3 });
        }
        if (entry.result) {
          doc
            .font("bold")
            .fontSize(10)
            .fillColor("#24342f")
            .text(reportText(entry.result), 48, doc.y + 6, { width, lineGap: 2 });
        }
        doc.moveDown(0.8);
      }
      doc.moveDown(0.5);
    }
  }
  try {
    doc.addPage();
    heading(report.title, 22);
    doc
      .font("regular")
      .fontSize(9)
      .fillColor("#526074")
      .text(reportText(report.community), { width })
      .text(`Gerado em ${date} (horário de Brasília)`, { width });
    doc.moveDown();
    heading("Resumo", 18);
    sections(report.summary);
    doc.addPage();
    heading("Detalhamento", 18);
    sections(report.details);
    const range = doc.bufferedPageRange();
    for (let page = range.start; page < range.start + range.count; page++) {
      doc.switchToPage(page);
      header();
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .font("regular")
        .fontSize(8)
        .fillColor("#526074")
        .text(`Juntaê · ${date} · Página ${page + 1} de ${range.count}`, 48, doc.page.height - 33, {
          width,
          align: "right",
          lineBreak: false,
        });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  } catch (error) {
    doc.destroy(error instanceof Error ? error : new Error("Falha ao gerar PDF."));
  }
  return result;
}

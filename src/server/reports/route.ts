import { z } from "zod";
import { routeErrorResponse } from "@/lib/http/route";
import { requireAuthenticatedUser } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { renderReportPdf } from "./document";
import { loadCommunityReport, type ReportKind } from "./service";

export async function reportPdfRoute(
  kind: ReportKind,
  params: Promise<{ communityId: string; id: string }>,
) {
  try {
    const user = await requireAuthenticatedUser();
    const { communityId, id } = await params;
    if (![communityId, id].every((value) => z.string().uuid().safeParse(value).success))
      throw new AppError("Identificador inválido.", 400);
    const report = await loadCommunityReport(user.id, communityId, kind, id);
    const bytes = await renderReportPdf(report);
    const filename = `${kind === "packing-lists" ? "lista" : kind === "cost-shares" ? "rateio" : "evento"}-${
      report.title
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9-]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80) || "resumo"
    }.pdf`;
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const response = routeErrorResponse(error);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
}

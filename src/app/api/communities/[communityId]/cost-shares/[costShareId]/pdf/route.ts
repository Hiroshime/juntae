import { reportPdfRoute } from "@/server/reports/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ communityId: string; costShareId: string }> },
) {
  return reportPdfRoute(
    "cost-shares",
    context.params.then(({ communityId, costShareId }) => ({ communityId, id: costShareId })),
  );
}

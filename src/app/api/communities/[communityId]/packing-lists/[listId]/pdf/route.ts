import { reportPdfRoute } from "@/server/reports/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ communityId: string; listId: string }> },
) {
  return reportPdfRoute(
    "packing-lists",
    context.params.then(({ communityId, listId }) => ({ communityId, id: listId })),
  );
}

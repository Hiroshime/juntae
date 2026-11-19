import { reportPdfRoute } from "@/server/reports/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ communityId: string; eventId: string }> },
) {
  return reportPdfRoute(
    "events",
    context.params.then(({ communityId, eventId }) => ({ communityId, id: eventId })),
  );
}

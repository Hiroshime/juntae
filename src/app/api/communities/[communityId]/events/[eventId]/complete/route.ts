import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, routeErrorResponse } from "@/lib/http/route";
import { requireAuthenticatedUser } from "@/server/authorization";
import { completeEvent } from "@/server/services/event-service";

const ids = z.object({ communityId: z.string().uuid(), eventId: z.string().uuid() });
type Context = { params: Promise<{ communityId: string; eventId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireAuthenticatedUser();
    const parsed = ids.safeParse(await params);
    if (!parsed.success)
      return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    const event = await completeEvent(user.id, parsed.data.communityId, parsed.data.eventId);
    return NextResponse.json({ event: { id: event.id, status: event.status } });
  } catch (error) {
    return routeErrorResponse(error);
  }
}

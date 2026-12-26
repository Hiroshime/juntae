import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/http/rate-limit";
import { assertSameOrigin, routeErrorResponse } from "@/lib/http/route";
import { eventReminderParamsSchema, eventReminderSchema } from "@/lib/validation/event-reminder";
import { requireAuthenticatedUser } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { sendEventReminder } from "@/server/services/event-reminder-service";

export const runtime = "nodejs";

type Context = { params: Promise<{ communityId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireAuthenticatedUser();
    const ids = eventReminderParamsSchema.safeParse(await params);
    if (!ids.success) throw new AppError("Comunidade inválida.");
    const input = eventReminderSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) throw new AppError(input.error.issues[0]?.message ?? "Lembrete inválido.");
    await enforceRateLimit(
      `event-reminder:${ids.data.communityId}:${user.id}:${input.data.kind}`,
      5,
      60 * 60 * 1_000,
    );
    return NextResponse.json(await sendEventReminder(user.id, ids.data.communityId, input.data));
  } catch (error) {
    return routeErrorResponse(error);
  }
}

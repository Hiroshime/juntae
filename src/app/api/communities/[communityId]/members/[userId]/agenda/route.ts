import { NextResponse } from "next/server";
import { assertSameOrigin, routeErrorResponse } from "@/lib/http/route";
import { memberAgendaParams, memberAgendaSchema } from "@/lib/validation/availability";
import { requireAuthenticatedUser } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { createMemberAgendaEntry } from "@/server/services/availability-service";

type Context = { params: Promise<{ communityId: string; userId: string }> };
export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuthenticatedUser();
    const ids = memberAgendaParams.safeParse(await params);
    if (!ids.success) throw new AppError("Comunidade ou membro inválido.");
    const input = memberAgendaSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) throw new AppError(input.error.issues[0].message);
    return NextResponse.json(
      await createMemberAgendaEntry(actor.id, ids.data.communityId, ids.data.userId, input.data),
      { status: 201 },
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
}

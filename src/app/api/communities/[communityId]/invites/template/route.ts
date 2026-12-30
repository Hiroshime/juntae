import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, routeErrorResponse } from "@/lib/http/route";
import { inviteTemplateSchema } from "@/lib/validation/community";
import { requireAuthenticatedUser } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { saveInviteTemplate } from "@/server/services/community-service";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ communityId: string }> },
) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuthenticatedUser();
    const { communityId } = await params;
    if (!z.string().uuid().safeParse(communityId).success)
      throw new AppError("Comunidade inválida.");
    const template = inviteTemplateSchema.safeParse(await request.json().catch(() => null));
    if (!template.success) throw new AppError(template.error.issues[0].message);
    return NextResponse.json(await saveInviteTemplate(actor.id, communityId, template.data));
  } catch (error) {
    return routeErrorResponse(error);
  }
}

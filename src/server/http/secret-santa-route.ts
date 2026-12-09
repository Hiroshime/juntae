import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, routeErrorResponse } from "@/lib/http/route";
import {
  secretSantaParticipationSchema,
  secretSantaRevealSchema,
} from "@/lib/validation/secret-santa";
import { requireAuthenticatedUser } from "@/server/authorization";
import { AppError } from "@/server/errors";
import {
  createSecretSanta,
  drawSecretSanta,
  getSecretSanta,
  listSecretSantas,
  revealSecretSanta,
  setSecretSantaParticipation,
} from "@/server/services/secret-santa-service";

type Action = "list" | "create" | "get" | "participate" | "draw" | "reveal";
type Params = { communityId: string; drawId?: string };
const ids = z.object({ communityId: z.string().uuid(), drawId: z.string().uuid().optional() });
const pagination = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000),
  take: z.coerce.number().int().min(1).max(50),
});

async function readJson(request: Request): Promise<unknown> {
  // These endpoints accept only short forms; bound chunked requests as well as Content-Length.
  const reader = request.body?.getReader();
  if (!reader) throw new AppError("Confira os dados enviados.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 32 * 1024) {
        await reader.cancel();
        throw new AppError("Os dados enviados são muito grandes.", 413, "BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new AppError("Confira os dados enviados.");
    }
  } finally {
    reader.releaseLock();
  }
}
function parsed<T>(result: z.ZodSafeParseResult<T>): T {
  if (!result.success)
    throw new AppError(result.error.issues[0]?.message || "Confira os dados enviados.");
  return result.data;
}
export async function secretSantaRoute(request: Request, params: Promise<Params>, action: Action) {
  let response: Response;
  try {
    if (!["list", "get"].includes(action)) assertSameOrigin(request);
    const user = await requireAuthenticatedUser();
    const { communityId, drawId } = parsed(ids.safeParse(await params));
    if (!["list", "create"].includes(action) && !drawId)
      throw new AppError("Identificador inválido.");
    switch (action) {
      case "list": {
        const query = new URL(request.url).searchParams;
        const options = parsed(
          pagination.safeParse({ page: query.get("page") ?? 1, take: query.get("take") ?? 20 }),
        );
        response = NextResponse.json(await listSecretSantas(user.id, communityId, options));
        break;
      }
      case "create": {
        const { secretSantaSchema } = await import("@/lib/validation/secret-santa");
        const input = parsed(secretSantaSchema.safeParse(await readJson(request)));
        const draw = await createSecretSanta(user.id, communityId, input);
        response = NextResponse.json({ draw: { id: draw.id } }, { status: 201 });
        break;
      }
      case "get":
        response = NextResponse.json({ draw: await getSecretSanta(user.id, communityId, drawId!) });
        break;
      case "participate": {
        const input = parsed(secretSantaParticipationSchema.safeParse(await readJson(request)));
        response = NextResponse.json({
          draw: await setSecretSantaParticipation(
            user.id,
            communityId,
            drawId!,
            input.participating,
          ),
        });
        break;
      }
      case "draw":
        response = NextResponse.json({
          draw: await drawSecretSanta(user.id, communityId, drawId!),
        });
        break;
      case "reveal":
        parsed(secretSantaRevealSchema.safeParse(await readJson(request)));
        response = NextResponse.json({
          pairs: await revealSecretSanta(user.id, communityId, drawId!),
        });
        break;
    }
  } catch (error) {
    response = routeErrorResponse(error);
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { readBoundedFormData } from "@/lib/http/bounded-form-data";
import { assertSameOrigin, routeErrorResponse } from "@/lib/http/route";
import { MAX_POLL_TXT_BYTES } from "@/lib/polls/txt";
import { pollParamsSchema } from "@/lib/validation/poll";
import { requireAuthenticatedUser } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { importPollOptionsTxt } from "@/server/services/poll-service";

export const runtime = "nodejs";
type Context = { params: Promise<{ communityId: string; pollId: string }> };
export async function POST(request: Request, { params }: Context) {
  try {
    assertSameOrigin(request);
    const user = await requireAuthenticatedUser();
    const ids = pollParamsSchema.safeParse(await params);
    if (!ids.success) throw new AppError("Identificador inválido.", 400);
    // The whole multipart request is bounded too, regardless of Content-Length or chunked transfer.
    const form = await readBoundedFormData(request, 1024 * 1024);
    const file = form.get("file");
    if (!(file instanceof File) || form.getAll("file").length !== 1)
      throw new AppError("Selecione um único arquivo TXT.");
    if (!file.name.toLowerCase().endsWith(".txt") || !file.size || file.size > MAX_POLL_TXT_BYTES)
      throw new AppError("Envie um arquivo .txt UTF-8 com até 64 KB.");
    const question = z
      .string()
      .uuid()
      .optional()
      .safeParse(form.get("questionId") ?? undefined);
    if (!question.success || form.getAll("questionId").length > 1)
      throw new AppError("Pergunta inválida.");
    const result = await importPollOptionsTxt(
      user.id,
      ids.data.communityId,
      ids.data.pollId,
      new Uint8Array(await file.arrayBuffer()),
      file.name,
      question.data,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return routeErrorResponse(error);
  }
}

import { randomInt } from "node:crypto";
import { MAX_SECRET_SANTA_PARTICIPANTS } from "@/lib/validation/secret-santa";
import { AppError } from "@/server/errors";

// Rejection sampling of uniform Fisher–Yates permutations produces uniform derangements.
// Never fall back to a biased cycle or accept an assignment supplied by the browser.
export function generateSecretSantaAssignments(participantIds: string[]) {
  if (participantIds.length < 2)
    throw new AppError(
      "São necessárias pelo menos 2 pessoas para sortear.",
      409,
      "TOO_FEW_PARTICIPANTS",
    );
  if (
    participantIds.length > MAX_SECRET_SANTA_PARTICIPANTS ||
    participantIds.some((id) => !id.trim()) ||
    new Set(participantIds).size !== participantIds.length
  )
    throw new AppError(
      "Confira a lista de participantes do amigo secreto.",
      400,
      "INVALID_PARTICIPANTS",
    );
  for (let attempt = 0; attempt < 128; attempt++) {
    const recipients = [...participantIds];
    for (let index = recipients.length - 1; index > 0; index--) {
      const selected = randomInt(index + 1);
      [recipients[index], recipients[selected]] = [recipients[selected], recipients[index]];
    }
    if (recipients.every((recipient, index) => recipient !== participantIds[index]))
      return participantIds.map((giverId, index) => ({ giverId, recipientId: recipients[index] }));
  }
  throw new AppError("Não foi possível concluir o sorteio. Tente novamente.", 503, "DRAW_RETRY");
}

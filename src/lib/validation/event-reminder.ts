import { z } from "zod";

const eventId = z.string().uuid("Evento inválido.");

export const eventReminderParamsSchema = z
  .object({ communityId: z.string().uuid("Comunidade inválida.") })
  .strict();

export const eventReminderSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.enum(["RSVP", "GOING"]),
      eventId,
    })
    .strict(),
  z
    .object({
      kind: z.literal("PAYMENT"),
      eventIds: z
        .array(eventId)
        .min(1, "Selecione ao menos um evento.")
        .max(10, "Selecione no máximo 10 eventos.")
        .refine((ids) => new Set(ids).size === ids.length, "Não repita eventos."),
    })
    .strict(),
]);

export type EventReminderInput = z.infer<typeof eventReminderSchema>;

import { z } from "zod";

export const MAX_SECRET_SANTA_PARTICIPANTS = 1000;
export const secretSantaSchema = z
  .object({
    title: z.string().trim().min(2, "Informe um nome com pelo menos 2 caracteres.").max(160),
    description: z
      .string()
      .trim()
      .max(5000)
      .nullish()
      .transform((value) => value || null),
    registrationClosesAt: z
      .string()
      .datetime({ offset: true, message: "Informe a data e o horário do prazo." }),
    timezone: z
      .string()
      .max(64)
      .refine((value) => {
        try {
          new Intl.DateTimeFormat("pt-BR", { timeZone: value }).format();
          return true;
        } catch {
          return false;
        }
      }, "Informe um fuso horário válido."),
  })
  .strict();
export const secretSantaParticipationSchema = z.object({ participating: z.boolean() }).strict();
export const secretSantaRevealSchema = z.object({ confirmed: z.literal(true) }).strict();
export type SecretSantaInput = z.input<typeof secretSantaSchema>;

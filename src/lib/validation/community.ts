import { z } from "zod";

const optionalUrl = z
  .union([z.string().trim().url("Informe uma URL válida.").max(2_000), z.literal("")])
  .transform((value) => value || null);

export const createCommunitySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da comunidade.").max(120),
  description: z
    .union([z.string().trim().max(1_000), z.literal("")])
    .transform((value) => value || null),
  avatarUrl: optionalUrl,
});

export const updateCommunitySchema = createCommunitySchema;

export const updateMemberRoleSchema = z.object({
  role: z.enum(["OWNER", "ADMIN", "MEMBER"]),
});

export const createInviteSchema = z.object({
  expiresAt: z
    .union([z.string().datetime({ offset: true }), z.literal(""), z.null()])
    .transform((value) => (value ? new Date(value) : null))
    .refine((value) => !value || value.getTime() > Date.now(), "A expiração deve estar no futuro."),
  maxUses: z.union([z.number().int().min(1).max(100), z.null()]).default(null),
});

export const inviteTemplateSchema = z.strictObject({
  subject: z
    .string()
    .trim()
    .min(1, "Informe o assunto.")
    .max(160)
    .regex(/^[^\u0000-\u001f\u007f]+$/, "O assunto precisa ter uma única linha."),
  body: z
    .string()
    .trim()
    .min(1, "Informe a mensagem.")
    .max(3000)
    .refine((value) => !value.includes("\u0000"), "Mensagem inválida."),
});

export const createInviteRequestSchema = createInviteSchema.extend({
  template: inviteTemplateSchema.optional(),
  recipientEmail: z
    .union([z.string().trim().email("Informe um e-mail válido.").max(320), z.literal(""), z.null()])
    .optional()
    .transform((value) => value || null),
});

import { describe, expect, it } from "vitest";
import { inviteTemplateSchema, createInviteRequestSchema } from "@/lib/validation/community";
import { memberAgendaSchema } from "@/lib/validation/availability";
import { renderInviteTemplate } from "@/lib/invite-template";

describe("convites e avisos da administração", () => {
  it("valida cabeçalhos e limites do modelo", () => {
    for (const subject of ["", "oi\r\nBcc: extra@example.com", "x".repeat(161)]) {
      expect(inviteTemplateSchema.safeParse({ subject, body: "Olá" }).success).toBe(false);
    }
    expect(
      createInviteRequestSchema.safeParse({
        expiresAt: null,
        template: { subject: "Ok", body: " " },
      }).success,
    ).toBe(false);
    expect(
      renderInviteTemplate(
        { subject: "Para {{comunidade}}", body: "{{administrador}}" },
        "Grupo\nA",
        "Nome",
      ).subject,
    ).toBe("Para Grupo A");
  });
  it("não aceita destinatários arbitrários", () => {
    const payload = {
      kind: "OVERRIDE",
      entry: {
        allDay: false,
        startAt: "2030-01-01T12:00:00Z",
        endAt: "2030-01-01T14:00:00Z",
        status: "WORKING",
      },
    };
    expect(memberAgendaSchema.parse(payload).notify).toBe(false);
    expect(
      memberAgendaSchema.safeParse({ ...payload, recipientEmail: "intruso@example.com" }).success,
    ).toBe(false);
    expect(memberAgendaSchema.safeParse({ ...payload, notify: "false" }).success).toBe(false);
  });
});

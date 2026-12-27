import { describe, expect, it } from "vitest";
import { eventReminderSchema } from "@/lib/validation/event-reminder";

const eventId = "550e8400-e29b-41d4-a716-446655440000";

describe("validação de lembretes de evento", () => {
  it.each(["RSVP", "GOING"])("aceita lembrete de %s para um evento", (kind) => {
    expect(eventReminderSchema.parse({ kind, eventId })).toEqual({
      kind,
      eventId,
    });
  });

  it("aceita de um a dez eventos financeiros sem repetição", () => {
    expect(eventReminderSchema.safeParse({ kind: "PAYMENT", eventIds: [eventId] }).success).toBe(
      true,
    );
    expect(eventReminderSchema.safeParse({ kind: "PAYMENT", eventIds: [] }).success).toBe(false);
    expect(
      eventReminderSchema.safeParse({ kind: "PAYMENT", eventIds: [eventId, eventId] }).success,
    ).toBe(false);
  });

  it("recusa campos extras e tipos desconhecidos", () => {
    expect(eventReminderSchema.safeParse({ kind: "RSVP", eventId, all: true }).success).toBe(false);
    expect(eventReminderSchema.safeParse({ kind: "AUTOMATIC", eventId }).success).toBe(false);
  });
});

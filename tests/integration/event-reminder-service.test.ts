import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { encryptEmailCredential } from "@/server/email/credentials";
import type { SmtpMessage } from "@/server/email/smtp-sender";
import { getEventReminderPanel, sendEventReminder } from "@/server/services/event-reminder-service";

describe.sequential("lembretes manuais de eventos", () => {
  const suffix = randomUUID();
  const previousKey = process.env.EMAIL_CREDENTIALS_ENCRYPTION_KEY;
  const previousUrl = process.env.APP_URL;
  let communityId = "";
  let ownerId = "";
  let adminId = "";
  let debtorId = "";
  let silentId = "";
  let outsiderId = "";
  let firstEventId = "";
  let secondEventId = "";

  beforeAll(async () => {
    vi.stubEnv("APP_URL", "https://juntae.test");
    process.env.EMAIL_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const users = await Promise.all(
      ["owner", "admin", "debtor", "silent", "outsider"].map((name) =>
        prisma.user.create({
          data: {
            email: `event-reminder-${name}-${suffix}@test.local`,
            name,
            passwordHash: "unused-test-hash",
          },
        }),
      ),
    );
    [ownerId, adminId, debtorId, silentId, outsiderId] = users.map((user) => user.id);
    communityId = (
      await prisma.community.create({
        data: {
          name: "Turma dos lembretes",
          slug: `event-reminders-${suffix}`,
          createdById: ownerId,
          members: {
            create: [
              { userId: ownerId, role: "OWNER" },
              { userId: adminId, role: "ADMIN" },
              { userId: debtorId, role: "MEMBER", displayName: "João da Chácara" },
              { userId: silentId, role: "MEMBER" },
            ],
          },
        },
      })
    ).id;
    await prisma.communityEmailSettings.create({
      data: {
        communityId,
        provider: "GMAIL",
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        username: "grupo@gmail.com",
        encryptedPassword: encryptEmailCredential(communityId, "senha-app-secreta"),
        fromName: "Turma",
        fromEmail: "grupo@gmail.com",
        enabled: true,
        eventReminderEmailsEnabled: true,
        lastTestSucceeded: true,
        updatedById: ownerId,
      },
    });
    const eventData = (title: string, cost: string, day: number) => ({
      communityId,
      createdById: ownerId,
      title,
      description: "Leve roupa de banho e confirme com antecedência.",
      startsAt: new Date(`2030-11-${day}T12:00:00.000Z`),
      endsAt: new Date(`2030-11-${day}T22:00:00.000Z`),
      timezone: "America/Sao_Paulo",
      locationName: "Chácara da turma",
      estimatedCost: cost,
      paymentTrackingEnabled: true,
      rsvps: { create: { userId: debtorId, status: "GOING" as const } },
    });
    firstEventId = (await prisma.event.create({ data: eventData("Chácara", "100", 20) })).id;
    secondEventId = (await prisma.event.create({ data: eventData("Passeio", "50", 21) })).id;
  });

  afterAll(async () => {
    if (communityId) await prisma.community.deleteMany({ where: { id: communityId } });
    await prisma.user.deleteMany({
      where: {
        id: { in: [ownerId, adminId, debtorId, silentId, outsiderId].filter(Boolean) },
      },
    });
    if (previousKey === undefined) delete process.env.EMAIL_CREDENTIALS_ENCRYPTION_KEY;
    else process.env.EMAIL_CREDENTIALS_ENCRYPTION_KEY = previousKey;
    if (previousUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousUrl;
    vi.unstubAllEnvs();
  });

  it("lista quem ainda não respondeu e contas com pendências", async () => {
    const panel = await getEventReminderPanel(ownerId, communityId, firstEventId);
    expect(panel).toMatchObject({
      emailReady: true,
      noResponseCount: 3,
      canSendRsvpReminder: true,
    });
    expect(panel.financialEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: firstEventId, pendingCents: 10_000, debtorCount: 1 }),
        expect.objectContaining({ id: secondEventId, pendingCents: 5_000, debtorCount: 1 }),
      ]),
    );
  });

  it("agrupa várias pendências e envia somente o saldo do destinatário", async () => {
    const messages: SmtpMessage[] = [];
    const result = await sendEventReminder(
      adminId,
      communityId,
      { kind: "PAYMENT", eventIds: [firstEventId, secondEventId] },
      async (message) => {
        messages.push(message);
      },
    );
    expect(result).toEqual({ total: 1, sent: 1, failed: 0 });
    expect(messages[0]).toMatchObject({
      to: expect.stringContaining("event-reminder-debtor-"),
      subject: "Lembrete de pendência financeira — Turma dos lembretes",
    });
    expect(messages[0].text).toContain("Chácara");
    expect(messages[0].text).toContain("Passeio");
    expect(messages[0].text).toContain("150,00");
    expect(messages[0].text).toContain("Chapolin Colorado");
    expect(messages[0].text).not.toContain("silent");
    expect(
      await prisma.emailDelivery.count({
        where: { communityId, kind: "EVENT_PAYMENT_REMINDER", status: "SENT" },
      }),
    ).toBe(1);
  });

  it("lembra individualmente apenas quem ainda não confirmou", async () => {
    const messages: SmtpMessage[] = [];
    const result = await sendEventReminder(
      ownerId,
      communityId,
      { kind: "RSVP", eventId: firstEventId },
      async (message) => {
        messages.push(message);
      },
    );
    expect(result).toEqual({ total: 3, sent: 3, failed: 0 });
    expect(messages.map((message) => message.to)).not.toContainEqual(
      expect.stringContaining("event-reminder-debtor-"),
    );
    expect(messages[0].text).toContain("Não se esqueça de confirmar sua presença");
    expect(messages[0].text).toContain(`/events/${firstEventId}`);
    expect(messages[0].html).toContain("Confirmar presença no Juntaê");
  });

  it("protege permissão, comunidade e finalidade de envio", async () => {
    await expect(
      sendEventReminder(
        debtorId,
        communityId,
        { kind: "RSVP", eventId: firstEventId },
        async () => {},
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(
      sendEventReminder(
        outsiderId,
        communityId,
        { kind: "RSVP", eventId: firstEventId },
        async () => {},
      ),
    ).rejects.toMatchObject({ status: 404 });

    await prisma.communityEmailSettings.update({
      where: { communityId },
      data: { eventReminderEmailsEnabled: false },
    });
    await expect(
      sendEventReminder(
        ownerId,
        communityId,
        { kind: "PAYMENT", eventIds: [firstEventId] },
        async () => {},
      ),
    ).rejects.toMatchObject({ status: 409, code: "EMAIL_SETTINGS_NOT_READY" });
  });
});

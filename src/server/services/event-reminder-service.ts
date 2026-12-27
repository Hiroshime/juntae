import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { getEnv } from "@/lib/env";
import type { EventReminderInput } from "@/lib/validation/event-reminder";
import { escapeHtml } from "@/lib/rich-text";
import { decryptEmailCredential } from "@/server/email/credentials";
import { classifyEmailError, sendSmtpMessage, type SmtpMessage } from "@/server/email/smtp-sender";
import { AppError, assertFound } from "@/server/errors";
import { loadEventAccount } from "@/server/services/event-account-service";

type EmailSender = (message: SmtpMessage) => Promise<void>;

const MAX_REMINDER_RECIPIENTS = 250;
const REMINDER_SEND_CONCURRENCY = 3;
const MAX_FINANCIAL_EVENTS = 10;

type ReminderContext = Awaited<ReturnType<typeof requireReminderAdmin>>;
type EmailSettings = NonNullable<ReminderContext["community"]["emailSettings"]>;

type FinancialReminderEvent = {
  id: string;
  title: string;
  startsAt: Date;
  currency: string;
  pendingCents: number;
  debtors: Array<{ id: string; name: string; dueCents: number }>;
};

export type EventReminderSendSummary = {
  total: number;
  sent: number;
  failed: number;
};

function safeHeader(value: string, max = 180) {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);
}

function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(cents / 100);
}

function formatEventDate(event: {
  startsAt: Date;
  endsAt: Date | null;
  allDay: boolean;
  timezone: string;
}) {
  const date = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "full",
    ...(event.allDay ? {} : { timeStyle: "short" }),
    timeZone: event.timezone,
  }).format(event.startsAt);
  if (!event.endsAt) return date;
  const end = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    ...(event.allDay ? {} : { timeStyle: "short" }),
    timeZone: event.timezone,
  }).format(event.allDay ? new Date(event.endsAt.getTime() - 1) : event.endsAt);
  return `${date} até ${end}`;
}

async function requireReminderAdmin(userId: string, communityId: string) {
  const membership = assertFound(
    await prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
      select: {
        role: true,
        user: { select: { name: true } },
        community: {
          select: {
            name: true,
            slug: true,
            emailSettings: true,
          },
        },
      },
    }),
    "Você não participa desta comunidade.",
  );
  if (membership.role === "MEMBER")
    throw new AppError("Apenas owners e administradores podem enviar lembretes.", 403, "FORBIDDEN");
  return membership;
}

function readySettings(context: ReminderContext) {
  const settings = assertFound(
    context.community.emailSettings,
    "Esta comunidade ainda não configurou o envio de e-mails.",
  );
  if (
    !settings.enabled ||
    !settings.eventReminderEmailsEnabled ||
    settings.lastTestSucceeded !== true
  )
    throw new AppError(
      "Habilite os lembretes de eventos e conclua um teste de e-mail antes de enviar.",
      409,
      "EMAIL_SETTINGS_NOT_READY",
    );
  return settings;
}

async function loadFinancialEvents(userId: string, communityId: string, requestedIds?: string[]) {
  return prisma.$transaction(
    async (tx) => {
      const [events, activeMembers] = await Promise.all([
        tx.event.findMany({
          where: {
            communityId,
            paymentTrackingEnabled: true,
            accountClosedAt: null,
            status: { in: ["PUBLISHED", "COMPLETED"] },
            ...(requestedIds ? { id: { in: requestedIds } } : {}),
          },
          orderBy: [{ startsAt: "desc" }, { id: "asc" }],
          take: requestedIds ? MAX_FINANCIAL_EVENTS : 20,
          select: { id: true, title: true, startsAt: true },
        }),
        tx.communityMember.findMany({
          where: { communityId },
          select: { userId: true },
        }),
      ]);
      if (requestedIds && events.length !== requestedIds.length)
        throw new AppError(
          "Um dos eventos selecionados não possui uma conta disponível para lembrete.",
          404,
          "EVENT_NOT_FOUND",
        );
      const activeIds = new Set(activeMembers.map((member) => member.userId));
      const result: FinancialReminderEvent[] = [];
      for (const event of events) {
        const account = await loadEventAccount(tx, userId, communityId, event.id);
        if (!account.summary || account.issues.length) {
          if (requestedIds)
            throw new AppError(
              `A conta de “${event.title}” precisa ser corrigida antes do lembrete.`,
              409,
              "ACCOUNT_INVALID",
            );
          continue;
        }
        const debtors = account.summary.people.filter(
          (person) => activeIds.has(person.id) && person.dueCents > 0,
        );
        if (!debtors.length) {
          if (requestedIds)
            throw new AppError(
              `O evento “${event.title}” não possui pendências de membros ativos.`,
              409,
              "NO_PAYMENT_REMINDERS",
            );
          continue;
        }
        result.push({
          ...event,
          currency: account.summary.currency,
          pendingCents: debtors.reduce((total, person) => total + person.dueCents, 0),
          debtors,
        });
      }
      return result;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}

function reminderAudience(
  communityId: string,
  eventId: string,
  kind: "RSVP" | "GOING",
): Prisma.CommunityMemberWhereInput {
  return {
    communityId,
    user: {
      eventRsvps: kind === "GOING" ? { some: { eventId, status: "GOING" } } : { none: { eventId } },
    },
  };
}

export async function getEventReminderPanel(userId: string, communityId: string, eventId: string) {
  const context = await requireReminderAdmin(userId, communityId);
  const event = assertFound(
    await prisma.event.findFirst({
      where: { id: eventId, communityId },
      select: { status: true },
    }),
    "Evento não encontrado.",
  );
  const count = (kind: "RSVP" | "GOING") =>
    event.status === "PUBLISHED"
      ? prisma.communityMember.count({ where: reminderAudience(communityId, eventId, kind) })
      : 0;
  const [noResponseCount, goingCount, financialEvents] = await Promise.all([
    count("RSVP"),
    count("GOING"),
    loadFinancialEvents(userId, communityId),
  ]);
  const settings = context.community.emailSettings;
  return {
    emailReady:
      settings?.enabled === true &&
      settings.eventReminderEmailsEnabled === true &&
      settings.lastTestSucceeded === true,
    noResponseCount,
    goingCount,
    canSendRsvpReminder: event.status === "PUBLISHED" && noResponseCount > 0,
    financialEvents: financialEvents.map((item) => ({
      id: item.id,
      title: item.title,
      startsAt: item.startsAt.toISOString(),
      currency: item.currency,
      pendingCents: item.pendingCents,
      debtorCount: item.debtors.length,
    })),
  };
}

async function sendOne(
  settings: EmailSettings,
  requestedById: string,
  recipient: { email: string },
  kind: "EVENT_RSVP_REMINDER" | "EVENT_GOING_REMINDER" | "EVENT_PAYMENT_REMINDER",
  subject: string,
  body: { text: string; html: string },
  password: string,
  sender: EmailSender,
) {
  const delivery = await prisma.emailDelivery.create({
    data: {
      communityId: settings.communityId,
      requestedById,
      kind,
      recipientEmail: recipient.email,
      subject,
    },
    select: { id: true },
  });
  try {
    await sender({
      host: settings.host,
      port: settings.port as 465 | 587,
      secure: settings.secure,
      username: settings.username,
      password,
      fromName: settings.fromName,
      fromEmail: settings.fromEmail,
      replyTo: settings.replyTo,
      to: recipient.email,
      subject,
      text: body.text,
      html: body.html,
    });
    await prisma.emailDelivery.update({
      where: { id: delivery.id },
      data: { status: "SENT", attemptCount: 1, sentAt: new Date() },
    });
    return true;
  } catch (error) {
    await prisma.emailDelivery.update({
      where: { id: delivery.id },
      data: { status: "FAILED", attemptCount: 1, errorCode: classifyEmailError(error) },
    });
    return false;
  }
}

async function runBatch<T>(items: T[], deliver: (item: T) => Promise<boolean>) {
  let sent = 0;
  let failed = 0;
  for (let index = 0; index < items.length; index += REMINDER_SEND_CONCURRENCY) {
    const results = await Promise.all(
      items.slice(index, index + REMINDER_SEND_CONCURRENCY).map(deliver),
    );
    sent += results.filter(Boolean).length;
    failed += results.filter((result) => !result).length;
  }
  return { total: items.length, sent, failed } satisfies EventReminderSendSummary;
}

async function sendRsvpReminder(
  userId: string,
  communityId: string,
  eventId: string,
  kind: "RSVP" | "GOING",
  context: ReminderContext,
  settings: EmailSettings,
  sender: EmailSender,
) {
  const event = assertFound(
    await prisma.event.findFirst({
      where: { id: eventId, communityId },
      select: {
        id: true,
        title: true,
        description: true,
        startsAt: true,
        endsAt: true,
        allDay: true,
        timezone: true,
        locationName: true,
        status: true,
      },
    }),
    "Evento não encontrado.",
  );
  if (event.status !== "PUBLISHED")
    throw new AppError(
      "Lembretes de presença são enviados somente para eventos publicados.",
      409,
      "RSVP_REMINDER_CLOSED",
    );
  const going = kind === "GOING";
  const recipients = await prisma.communityMember.findMany({
    where: reminderAudience(communityId, eventId, kind),
    orderBy: { joinedAt: "asc" },
    take: MAX_REMINDER_RECIPIENTS + 1,
    select: {
      displayName: true,
      user: {
        select: {
          email: true,
          name: true,
          eventRsvps: {
            where: { eventId, status: "GOING" },
            select: { attendanceDays: { select: { date: true }, orderBy: { date: "asc" } } },
          },
        },
      },
    },
  });
  if (!recipients.length)
    throw new AppError(
      going
        ? "Ninguém confirmou presença neste evento."
        : "Todos os membros já responderam a este evento.",
      409,
      "NO_RSVP_REMINDERS",
    );
  if (recipients.length > MAX_REMINDER_RECIPIENTS)
    throw new AppError(
      `O envio direto suporta até ${MAX_REMINDER_RECIPIENTS} destinatários.`,
      409,
      "EMAIL_RECIPIENT_LIMIT",
    );
  const eventUrl = new URL(
    `/app/${encodeURIComponent(context.community.slug)}/events/${event.id}`,
    getEnv().APP_URL,
  ).toString();
  const heading = going ? "Lembrete do evento" : "Confirme sua presença";
  const intro = going
    ? "Você confirmou presença no evento"
    : "Não se esqueça de confirmar sua presença no evento";
  const action = going ? "Ver evento no Juntaê" : "Confirmar presença no Juntaê";
  const subject = safeHeader(`${heading} — ${event.title}`);
  const eventDate = formatEventDate(event);
  const location = event.locationName?.trim() || "Local ainda não informado";
  const description = event.description?.trim().slice(0, 1_000) || "";
  const password = decryptEmailCredential(communityId, settings.encryptedPassword);
  return runBatch(recipients, async (recipient) => {
    const name = recipient.displayName || recipient.user.name;
    const days = recipient.user.eventRsvps?.[0]?.attendanceDays
      .map(({ date }) => date.toLocaleDateString("pt-BR", { timeZone: "UTC" }))
      .join(", ");
    const text = [
      `Olá, ${name}!`,
      "",
      `${intro} “${event.title}”.`,
      `Data: ${eventDate}`,
      ...(days ? [`Seus dias confirmados: ${days}`] : []),
      `Local: ${location}`,
      ...(description ? [`Detalhes: ${description}`] : []),
      "",
      `${action}: ${eventUrl}`,
    ].join("\n");
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#202124;max-width:640px">
      <p>Olá, <strong>${escapeHtml(name)}</strong>!</p>
      <h2 style="color:#4d35ba">${heading}</h2>
      <p>${intro} <strong>${escapeHtml(event.title)}</strong>.</p>
      <div style="background:#f5f2ff;border-radius:12px;padding:16px">
        <p style="margin:0 0 8px"><strong>Data:</strong> ${escapeHtml(eventDate)}</p>
        ${days ? `<p><strong>Seus dias confirmados:</strong> ${escapeHtml(days)}</p>` : ""}
        <p style="margin:0"><strong>Local:</strong> ${escapeHtml(location)}</p>
        ${description ? `<p style="margin:8px 0 0"><strong>Detalhes:</strong> ${escapeHtml(description).replaceAll("\n", "<br>")}</p>` : ""}
      </div>
      <p><a href="${escapeHtml(eventUrl)}" style="display:inline-block;background:#4d35ba;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px">${action}</a></p>
      <p style="color:#777;font-size:12px">Lembrete enviado manualmente por ${escapeHtml(context.user.name)} em ${escapeHtml(context.community.name)}.</p>
    </div>`;
    return sendOne(
      settings,
      userId,
      { email: recipient.user.email },
      going ? "EVENT_GOING_REMINDER" : "EVENT_RSVP_REMINDER",
      subject,
      { text, html },
      password,
      sender,
    );
  });
}

async function sendPaymentReminder(
  userId: string,
  communityId: string,
  eventIds: string[],
  context: ReminderContext,
  settings: EmailSettings,
  sender: EmailSender,
) {
  const events = await loadFinancialEvents(userId, communityId, eventIds);
  const byUser = new Map<
    string,
    Array<{ id: string; title: string; currency: string; dueCents: number }>
  >();
  for (const event of events)
    for (const debtor of event.debtors) {
      const rows = byUser.get(debtor.id) ?? [];
      rows.push({
        id: event.id,
        title: event.title,
        currency: event.currency,
        dueCents: debtor.dueCents,
      });
      byUser.set(debtor.id, rows);
    }
  const recipients = await prisma.communityMember.findMany({
    where: { communityId, userId: { in: [...byUser.keys()] } },
    orderBy: { joinedAt: "asc" },
    select: {
      userId: true,
      displayName: true,
      user: { select: { email: true, name: true } },
    },
  });
  if (!recipients.length)
    throw new AppError(
      "Os eventos selecionados não possuem pendências de membros ativos.",
      409,
      "NO_PAYMENT_REMINDERS",
    );
  if (recipients.length > MAX_REMINDER_RECIPIENTS)
    throw new AppError(
      `O envio direto suporta até ${MAX_REMINDER_RECIPIENTS} destinatários.`,
      409,
      "EMAIL_RECIPIENT_LIMIT",
    );
  const subject = safeHeader(`Lembrete de pendência financeira — ${context.community.name}`);
  const password = decryptEmailCredential(communityId, settings.encryptedPassword);
  return runBatch(recipients, async (recipient) => {
    const name = recipient.displayName || recipient.user.name;
    const rows = byUser.get(recipient.userId)!;
    const totals = new Map<string, number>();
    for (const row of rows)
      totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.dueCents);
    const totalText = [...totals.entries()]
      .map(([currency, cents]) => formatMoney(cents, currency))
      .join(" + ");
    const plainRows = rows.map(
      (row) =>
        `- ${row.title}: ${formatMoney(row.dueCents, row.currency)}\n  ${new URL(`/app/${encodeURIComponent(context.community.slug)}/events/${row.id}#conta`, getEnv().APP_URL).toString()}`,
    );
    const htmlRows = rows
      .map((row) => {
        const url = new URL(
          `/app/${encodeURIComponent(context.community.slug)}/events/${row.id}#conta`,
          getEnv().APP_URL,
        ).toString();
        return `<li style="margin-bottom:10px"><a href="${escapeHtml(url)}"><strong>${escapeHtml(row.title)}</strong></a><br><span>${escapeHtml(formatMoney(row.dueCents, row.currency))}</span></li>`;
      })
      .join("");
    const text = [
      `Olá, ${name}!`,
      "",
      "Este é um lembrete de pendência financeira para os seguintes eventos:",
      ...plainRows,
      "",
      `Ainda falta acertar: ${totalText}.`,
      "Evite cobranças pelo Chapolin Colorado — ele é brabo. 😄",
      "",
      "Abra os links acima para conferir a composição da conta e os pagamentos já registrados.",
    ].join("\n");
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#202124;max-width:640px"><p>Olá, <strong>${escapeHtml(name)}</strong>!</p><h2 style="color:#4d35ba">Lembrete de pendência financeira</h2><p>Constam valores pendentes nos seguintes eventos:</p><ul style="padding-left:22px">${htmlRows}</ul><div style="background:#fff4df;border-radius:12px;padding:16px;margin:18px 0"><strong>Ainda falta acertar: ${escapeHtml(totalText)}.</strong></div><p>Evite cobranças pelo <strong>Chapolin Colorado</strong> — ele é brabo. 😄</p><p style="color:#666">Abra cada evento para conferir a composição da conta e os pagamentos já registrados.</p><p style="color:#777;font-size:12px">Lembrete enviado manualmente por ${escapeHtml(context.user.name)} em ${escapeHtml(context.community.name)}.</p></div>`;
    return sendOne(
      settings,
      userId,
      { email: recipient.user.email },
      "EVENT_PAYMENT_REMINDER",
      subject,
      { text, html },
      password,
      sender,
    );
  });
}

export async function sendEventReminder(
  userId: string,
  communityId: string,
  input: EventReminderInput,
  sender: EmailSender = sendSmtpMessage,
): Promise<EventReminderSendSummary> {
  const context = await requireReminderAdmin(userId, communityId);
  const settings = readySettings(context);
  return input.kind !== "PAYMENT"
    ? sendRsvpReminder(userId, communityId, input.eventId, input.kind, context, settings, sender)
    : sendPaymentReminder(userId, communityId, input.eventIds, context, settings, sender);
}

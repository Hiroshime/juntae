"use client";

import Link from "next/link";
import { useState } from "react";
import type { EventReminderInput } from "@/lib/validation/event-reminder";

type ReminderKind = EventReminderInput["kind"];

type FinancialEvent = {
  id: string;
  title: string;
  startsAt: string;
  currency: string;
  pendingCents: number;
  debtorCount: number;
};

type SendSummary = { total: number; sent: number; failed: number; error?: string };

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(cents / 100);
}

export function EventReminderPanel({
  communityId,
  communitySlug,
  currentEventId,
  emailReady,
  noResponseCount,
  goingCount,
  canSendRsvpReminder,
  financialEvents,
}: {
  communityId: string;
  communitySlug: string;
  currentEventId: string;
  emailReady: boolean;
  noResponseCount: number;
  goingCount: number;
  canSendRsvpReminder: boolean;
  financialEvents: FinancialEvent[];
}) {
  const initialFinancialIds = financialEvents.some((event) => event.id === currentEventId)
    ? [currentEventId]
    : [];
  const [selectedIds, setSelectedIds] = useState<string[]>(initialFinancialIds);
  const [pending, setPending] = useState<ReminderKind | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  function toggleEvent(eventId: string) {
    setSelectedIds((current) =>
      current.includes(eventId)
        ? current.filter((candidate) => candidate !== eventId)
        : [...current, eventId],
    );
  }

  async function send(kind: ReminderKind) {
    if (!emailReady) return;
    if (kind === "PAYMENT" && !selectedIds.length) {
      setMessage({ error: true, text: "Selecione ao menos um evento com pendência." });
      return;
    }
    const confirmation = {
      RSVP: `Enviar um lembrete individual para ${noResponseCount} ${noResponseCount === 1 ? "membro que ainda não respondeu" : "membros que ainda não responderam"}?`,
      GOING: `Enviar os detalhes do evento para ${goingCount} ${goingCount === 1 ? "pessoa que confirmou presença" : "pessoas que confirmaram presença"}?`,
      PAYMENT: `Enviar cobranças individuais referentes a ${selectedIds.length} ${selectedIds.length === 1 ? "evento" : "eventos"}? Cada pessoa verá somente as próprias pendências.`,
    };
    if (!window.confirm(confirmation[kind])) return;
    setPending(kind);
    setMessage(null);
    try {
      const response = await fetch(`/api/communities/${communityId}/events/reminders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          kind === "PAYMENT" ? { kind, eventIds: selectedIds } : { kind, eventId: currentEventId },
        ),
      });
      const result = (await response.json().catch(() => ({}))) as SendSummary;
      if (!response.ok) throw new Error(result.error ?? "Não foi possível enviar o lembrete.");
      setMessage({
        error: result.failed > 0,
        text: result.failed
          ? `${result.sent} de ${result.total} e-mails enviados. ${result.failed} falharam; consulte o histórico nas configurações.`
          : `${result.sent} ${result.sent === 1 ? "lembrete enviado" : "lembretes enviados"} com sucesso.`,
      });
    } catch (error) {
      setMessage({
        error: true,
        text: error instanceof Error ? error.message : "Falha na conexão. Tente novamente.",
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="card event-reminders" aria-labelledby="event-reminders-title">
      <div className="card-header">
        <div>
          <div className="eyebrow">Comunicação do evento</div>
          <h2 id="event-reminders-title">Lembretes por e-mail</h2>
        </div>
        <span className={`status-dot ${emailReady ? "active" : "inactive"}`}>
          {emailReady ? "Envio habilitado" : "Configuração necessária"}
        </span>
      </div>

      {!emailReady && (
        <div className="event-reminder-setup">
          <p className="muted">
            O proprietário da comunidade precisa ativar os lembretes de eventos e concluir o teste
            de e-mail.
          </p>
          <Link className="button secondary" href={`/app/${communitySlug}/settings#email`}>
            Abrir configurações de e-mail
          </Link>
        </div>
      )}

      <div className="event-reminder-grid">
        <div className="event-reminder-audiences">
          <article className="event-reminder-option">
            <div>
              <h3>Confirmação de presença</h3>
              <p className="muted small">
                Envia os dados deste evento e o link de confirmação somente para quem ainda não
                respondeu.
              </p>
            </div>
            <strong>
              {noResponseCount}{" "}
              {noResponseCount === 1 ? "pessoa sem resposta" : "pessoas sem resposta"}
            </strong>
            <button
              className="button secondary"
              disabled={!emailReady || !canSendRsvpReminder || pending !== null}
              onClick={() => void send("RSVP")}
              type="button"
            >
              {pending === "RSVP" ? "Enviando…" : "Enviar lembrete de confirmação"}
            </button>
          </article>
          <article className="event-reminder-option">
            <div>
              <h3>Presença confirmada</h3>
              <p className="muted small">
                Envia data, local e link do evento para quem marcou “Vou”, incluindo os dias
                escolhidos.
              </p>
            </div>
            <strong>
              {goingCount} {goingCount === 1 ? "pessoa confirmada" : "pessoas confirmadas"}
            </strong>
            <button
              className="button secondary"
              disabled={!emailReady || !goingCount || pending !== null}
              onClick={() => void send("GOING")}
              type="button"
            >
              {pending === "GOING" ? "Enviando…" : "Enviar lembrete aos confirmados"}
            </button>
          </article>
        </div>

        <article className="event-reminder-option">
          <div>
            <h3>Pendências financeiras</h3>
            <p className="muted small">
              Selecione até 10 eventos. Cada membro recebe somente os próprios valores ainda não
              acertados.
            </p>
          </div>
          {financialEvents.length ? (
            <fieldset className="event-reminder-events" disabled={pending !== null}>
              <legend className="sr-only">Eventos incluídos na cobrança</legend>
              {financialEvents.map((event) => (
                <label className="event-reminder-event" key={event.id}>
                  <input
                    checked={selectedIds.includes(event.id)}
                    disabled={
                      pending !== null ||
                      (!selectedIds.includes(event.id) && selectedIds.length >= 10)
                    }
                    onChange={() => toggleEvent(event.id)}
                    type="checkbox"
                  />
                  <span>
                    <strong>{event.title}</strong>
                    <small>
                      {money(event.pendingCents, event.currency)} pendentes · {event.debtorCount}{" "}
                      {event.debtorCount === 1 ? "pessoa" : "pessoas"}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <p className="muted small">Nenhuma conta possui pendência para membros ativos.</p>
          )}
          <button
            className="button secondary"
            disabled={!emailReady || !selectedIds.length || pending !== null}
            onClick={() => void send("PAYMENT")}
            type="button"
          >
            {pending === "PAYMENT" ? "Enviando…" : "Enviar lembrete de cobrança"}
          </button>
        </article>
      </div>

      {message && (
        <div
          className={message.error ? "error" : "success"}
          role={message.error ? "alert" : "status"}
        >
          {message.text}
        </div>
      )}
    </section>
  );
}

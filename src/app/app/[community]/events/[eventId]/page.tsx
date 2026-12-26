import Link from "next/link";
import { notFound } from "next/navigation";
import { ExportPdfButton } from "@/components/export-pdf-button";
import { AppHeader } from "@/components/app-header";
import { Avatar } from "@/components/avatar";
import { ShareActions } from "@/components/share-actions";
import { EventActions } from "@/features/events/event-actions";
import { EventAccount } from "@/features/events/event-account";
import { AdminRsvpManager } from "@/features/events/admin-rsvp-manager";
import { EventReminderPanel } from "@/features/events/event-reminder-panel";
import { getEventAccount } from "@/server/services/event-account-service";
import { getEventReminderPanel } from "@/server/services/event-reminder-service";
import {
  eventStatusClass,
  eventStatusLabels,
  formatEventDate,
  rsvpStatusLabels,
} from "@/features/events/status";
import { requirePageUser } from "@/lib/auth/page-session";
import { getMembershipBySlug } from "@/server/services/community-service";
import { getEvent } from "@/server/services/event-service";
import { listPackingLists } from "@/server/services/packing-list-service";
import { listPolls } from "@/server/services/poll-service";
import { pollStatusLabels, pollTypeLabels } from "@/features/polls/status";

export const dynamic = "force-dynamic";

function formatCurrency(value: number | string, currency: string) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(Number(value));
}

export default async function EventPage({
  params,
}: {
  params: Promise<{ community: string; eventId: string }>;
}) {
  const { community: slug, eventId } = await params;
  const user = await requirePageUser(`/app/${slug}/events/${eventId}`);
  const membership = await getMembershipBySlug(user.id, slug);
  if (!membership) notFound();
  const event = await getEvent(user.id, membership.communityId, eventId).catch(() => null);
  if (!event) notFound();
  const acceptsRsvp = event.status === "PUBLISHED";
  const account = await getEventAccount(user.id, membership.communityId, eventId);
  const reminders = event.canManageRsvps
    ? await getEventReminderPanel(user.id, membership.communityId, eventId)
    : null;
  const packingLists = await listPackingLists(user.id, membership.communityId, 1, eventId);
  const polls = await listPolls(user.id, membership.communityId, {
    scope: "ALL",
    take: 10,
    eventId,
  });

  return (
    <main className="shell">
      <div className="container">
        <AppHeader user={user} community={membership.community} role={membership.role} />
        <section className="page">
          <Link className="small muted" href={`/app/${slug}/events`}>
            ← Voltar para eventos
          </Link>
          <div className="event-detail-heading">
            <div>
              <span className={`event-status ${eventStatusClass(event.status)}`}>
                {eventStatusLabels[event.status]}
              </span>
              <h1>{event.title}</h1>
              <p className="lead event-date">{formatEventDate(event)}</p>
            </div>
            <EventActions
              acceptsRsvp={acceptsRsvp}
              canManage={event.canManage}
              communityId={membership.communityId}
              communitySlug={slug}
              currentRsvp={event.myRsvp}
              currentAttendanceIsPartial={event.myAttendanceIsPartial}
              initialAttendanceDates={event.myAttendanceDates}
              attendanceDates={event.attendanceDates}
              allowMaybe={event.allowMaybe}
              allowPartialAttendance={event.allowPartialAttendance}
              eventId={event.id}
            />
            {(event.status === "COMPLETED" || account.closedAt) && (
              <ExportPdfButton
                href={`/api/communities/${membership.communityId}/events/${event.id}/pdf`}
              />
            )}
            <ShareActions
              path={`/app/${slug}/events/${event.id}`}
              text={`📅 ${event.title}\n🗓️ ${formatEventDate(event)}${event.locationName ? `\n📍 ${event.locationName}` : ""}\n👥 ${event.rsvpSummary.GOING} confirmados\n\nConfirme sua presença:`}
              title={event.title}
            />
            <Link className="button secondary" href={`/app/${slug}/cost-shares?event=${event.id}`}>
              Criar rateio
            </Link>
            <Link
              className="button secondary"
              href={`/app/${slug}/packing-lists?event=${event.id}`}
            >
              Criar lista
            </Link>
            <Link className="button secondary" href={`/app/${slug}/polls/new?event=${event.id}`}>
              Criar votação
            </Link>
          </div>
          {event.status === "COMPLETED" && (
            <p className="muted event-notice">
              Evento concluído. O PDF está disponível para conferência.
              {!account.closedAt &&
                " A conta pode continuar aberta até o acerto dos pagamentos e reembolsos."}
            </p>
          )}
          {event.status === "CANCELLED" && (
            <div className="error event-notice">
              Este evento foi cancelado. As informações e respostas foram preservadas.
            </div>
          )}
          <div className="grid event-detail-grid">
            <section className="card event-info">
              <h2>Detalhes</h2>
              {event.description && <p className="event-description">{event.description}</p>}
              <dl>
                <div>
                  <dt>Data</dt>
                  <dd>{formatEventDate(event)}</dd>
                </div>
                {event.locationName && (
                  <div>
                    <dt>Local</dt>
                    <dd>{event.locationName}</dd>
                  </div>
                )}
                {event.locationAddress && (
                  <div>
                    <dt>Endereço</dt>
                    <dd>{event.locationAddress}</dd>
                  </div>
                )}
                {event.locationUrl && (
                  <div>
                    <dt>Link</dt>
                    <dd>
                      <a href={event.locationUrl} rel="noreferrer" target="_blank">
                        Abrir local ↗
                      </a>
                    </dd>
                  </div>
                )}
                {event.estimatedCost && (
                  <>
                    <div>
                      <dt>Custo estimado</dt>
                      <dd>{formatCurrency(event.estimatedCost, event.currency)}</dd>
                    </div>
                    <div>
                      <dt>
                        {event.billingMode === "EQUAL"
                          ? "Por pessoa confirmada"
                          : "Divisão do custo"}
                      </dt>
                      <dd>
                        {event.estimatedCostPerConfirmed == null ? (
                          event.billingMode === "EQUAL" ? (
                            "Aguardando confirmações"
                          ) : (
                            <a href="#divisao">
                              Ver divisão por {event.billingMode === "NIGHT" ? "noites" : "dias"}
                            </a>
                          )
                        ) : (
                          formatCurrency(event.estimatedCostPerConfirmed, event.currency)
                        )}
                      </dd>
                    </div>
                  </>
                )}
                <div>
                  <dt>Criado por</dt>
                  <dd>{event.createdBy.name}</dd>
                </div>
                <div>
                  <dt>Respostas</dt>
                  <dd>
                    Vou{event.allowMaybe ? ", Talvez" : ""} e Não vou
                    {event.allowPartialAttendance && event.attendanceDates.length > 1
                      ? " · dias específicos permitidos"
                      : ""}
                  </dd>
                </div>
              </dl>
            </section>
            <aside className="card attendance-card">
              <div className="card-header">
                <h2>Participação</h2>
                <strong>{event.rsvpSummary.totalResponses} respostas</strong>
              </div>
              <div className="attendance-metrics">
                <div>
                  <strong>{event.rsvpSummary.GOING}</strong>
                  <span>vão</span>
                </div>
                <div>
                  <strong>{event.rsvpSummary.MAYBE}</strong>
                  <span>talvez</span>
                </div>
                <div>
                  <strong>{event.rsvpSummary.NOT_GOING}</strong>
                  <span>não vão</span>
                </div>
              </div>
              {event.participantLimit && (
                <div className={`capacity ${event.limitReached ? "capacity-full" : ""}`}>
                  <strong>
                    {event.remainingSpots}{" "}
                    {event.remainingSpots === 1 ? "vaga restante" : "vagas restantes"}
                  </strong>
                  <span>Limite informado: {event.participantLimit}</span>
                  {event.limitReached && (
                    <small>O limite é informativo; respostas “Vou” continuam permitidas.</small>
                  )}
                </div>
              )}
            </aside>
          </div>
          <EventAccount
            account={account}
            communityId={membership.communityId}
            communitySlug={slug}
            eventId={eventId}
          />
          {reminders && (
            <EventReminderPanel
              {...reminders}
              communityId={membership.communityId}
              communitySlug={slug}
              currentEventId={event.id}
            />
          )}
          <section className="participants-section">
            <div className="card-header">
              <div>
                <div className="eyebrow">Quem leva o quê?</div>
                <h2>Listas deste evento</h2>
              </div>
              <Link href={`/app/${slug}/packing-lists?event=${event.id}`}>
                Ver listas ({packingLists.count})
              </Link>
            </div>
            {packingLists.lists.length ? (
              <div className="packing-list-cards">
                {packingLists.lists.map((list) => (
                  <Link
                    className="card cost-share-card"
                    key={list.id}
                    href={`/app/${slug}/packing-lists/${list.id}`}
                  >
                    <h3>{list.title}</h3>
                    <span>
                      {list._count.items} itens · {list.closed ? "Fechada" : "Aberta"}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">
                Organize comidas, bebidas e outros itens criando uma lista para este evento.
              </p>
            )}
          </section>
          <section className="participants-section" aria-label="Votações deste evento">
            <div className="card-header">
              <h2>Votações deste evento</h2>
              <Link href={`/app/${slug}/polls?event=${event.id}&scope=ALL`}>
                Ver todas as votações
              </Link>
            </div>
            {polls.length ? (
              <div className="poll-grid">
                {polls.map((poll) => (
                  <Link
                    className="card poll-card"
                    key={poll.id}
                    href={`/app/${slug}/polls/${poll.id}`}
                  >
                    <div className="card-header">
                      <span className={`poll-status poll-status-${poll.status.toLowerCase()}`}>
                        {pollStatusLabels[poll.status]}
                      </span>
                      <span className="muted small">{pollTypeLabels[poll.type]}</span>
                    </div>
                    <h3>{poll.title}</h3>
                    <p className="small muted">
                      {poll.totalVoters} {poll.totalVoters === 1 ? "votante" : "votantes"}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">
                Crie uma votação para decidir os detalhes deste evento com a comunidade.
              </p>
            )}
          </section>
          {event.canManageRsvps && acceptsRsvp && (
            <section className="participants-section">
              <div className="card-header">
                <div>
                  <div className="eyebrow">Administração</div>
                  <h2>Respostas dos membros</h2>
                </div>
              </div>
              <AdminRsvpManager
                allowMaybe={event.allowMaybe}
                communityId={membership.communityId}
                eventId={event.id}
                members={event.rsvpMembers}
              />
            </section>
          )}
          <section className="participants-section">
            <div className="card-header">
              <div>
                <div className="eyebrow">Participantes</div>
                <h2>Respostas da comunidade</h2>
              </div>
            </div>
            {event.participants.length ? (
              <div className="participant-groups">
                {(["GOING", "MAYBE", "NOT_GOING"] as const).map((status) => {
                  const participants = event.participants.filter(
                    (person) => person.status === status,
                  );
                  return (
                    <section className="card participant-group" key={status}>
                      <h3>
                        {rsvpStatusLabels[status]} <span>{participants.length}</span>
                      </h3>
                      <div className="participant-list">
                        {participants.map((person) => (
                          <div className="participant" key={person.userId}>
                            <Avatar name={person.name} url={person.avatarUrl} size="small" />
                            <span>
                              {person.name}
                              {person.attendingSpecificDays && (
                                <small>
                                  {person.attendanceDates
                                    .map((date) =>
                                      new Intl.DateTimeFormat("pt-BR", {
                                        day: "2-digit",
                                        month: "short",
                                        timeZone: "UTC",
                                      }).format(new Date(`${date}T00:00:00Z`)),
                                    )
                                    .join(", ")}
                                </small>
                              )}
                            </span>
                          </div>
                        ))}
                        {!participants.length && <p className="muted small">Ninguém ainda.</p>}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="card empty-state compact">
                <p className="muted">Ainda não há respostas para este evento.</p>
              </div>
            )}
          </section>
          {event.costShares.length > 0 && (
            <section className="participants-section">
              <div className="card-header">
                <div>
                  <div className="eyebrow">Despesas</div>
                  <h2>Rateios deste evento</h2>
                </div>
              </div>
              <div className="cost-share-list">
                {event.costShares.map((share) => (
                  <Link
                    className="card cost-share-card"
                    href={`/app/${slug}/cost-shares/${share.id}`}
                    key={share.id}
                  >
                    <h3>{share.title}</h3>
                    <span
                      className={`status-dot ${share.status === "OPEN" ? "active" : "inactive"}`}
                    >
                      {share.status === "OPEN" ? "Aberto" : "Fechado"}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </section>
      </div>
    </main>
  );
}

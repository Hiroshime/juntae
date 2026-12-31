"use client";

import { useState, type ReactNode } from "react";
import type { getAgendaAdministration } from "@/server/services/availability-service";
import { ScheduleManager, minuteToTime } from "./schedule-manager";
import { AvailabilityForms } from "./availability-forms";

type Member = Awaited<ReturnType<typeof getAgendaAdministration>>["members"][number];
export type AgendaTarget = { userId: string; name: string; emailReady: boolean };

const periodLabels = { future: "Agendada", past: "Encerrada", current: "Em vigor" };

function MemberSchedules({ member }: { member: Member }) {
  if (!member.schedules.length) return null;
  return (
    <section className="agenda-saved" aria-label={`Escalas de ${member.name}`}>
      <h3>Escalas de {member.name}</h3>
      <div className="schedule-list">
        {member.schedules.map((rule) => (
          <article className="schedule-row" key={rule.id}>
            <div>
              <strong>{rule.name}</strong>
              <p className="muted small">
                {rule.workDays ? `Ciclo ${rule.workDays}×${rule.restDays}` : "Semanal"}
                {rule.workStartMinute != null && rule.workEndMinute != null
                  ? ` · ${minuteToTime(rule.workStartMinute)}–${minuteToTime(rule.workEndMinute)}`
                  : " · dia inteiro"}
                {" · "}
                {rule.startDate.split("-").reverse().join("/")}
                {rule.endDate && ` até ${rule.endDate.split("-").reverse().join("/")}`}
              </p>
            </div>
            <span className="small">{periodLabels[rule.period]}</span>
          </article>
        ))}
      </div>
    </section>
  );
}

export function MemberAgenda({
  communityId,
  members,
  emailReady,
  holidays,
  children,
}: {
  communityId: string;
  members: Member[];
  emailReady: boolean;
  holidays: Array<{ date: string; name: string }>;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState("");
  const [savingShift, setSavingShift] = useState(false);
  const member = members.find((item) => item.userId === selected);
  const missing = members.filter((item) => !item.active).length;
  if (!members.length && !selected) return children;
  return (
    <>
      <section className="card agenda-target">
        <div className="field">
          <label htmlFor="agenda-member">Cadastrar na agenda de</label>
          <select
            id="agenda-member"
            disabled={savingShift}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Minha agenda</option>
            {members.map((item) => (
              <option key={item.userId} value={item.userId}>
                {item.name} ·{" "}
                {item.active
                  ? "Com escala"
                  : item.schedules.some((rule) => rule.period === "future")
                    ? "Escala futura"
                    : "Sem escala ativa"}
              </option>
            ))}
          </select>
        </div>
        <div>
          {member ? (
            <>
              <strong>
                Agenda de {member.name} · {member.timezone}
              </strong>
              <p className="muted small">
                {member.active
                  ? "Já existe uma escala ativa. Uma nova terá prioridade nos dias em comum."
                  : "Adicione uma escala ou uma ocorrência avulsa. A pessoa poderá ajustar o registro."}
              </p>
              {!emailReady && (
                <p className="muted small">
                  Para enviar avisos, o proprietário precisa habilitá-los em E-mail da comunidade e
                  concluir o teste.
                </p>
              )}
            </>
          ) : (
            <p className="muted">
              Escolha um membro para cadastrar turnos, folgas e férias. {missing} de{" "}
              {members.length} sem escala ativa hoje.
            </p>
          )}
        </div>
        {member && <MemberSchedules member={member} />}
      </section>
      {!selected ? (
        children
      ) : member ? (
        <div className="grid schedule-layout" key={selected}>
          <ScheduleManager
            communityId={communityId}
            initialDate={member.today}
            holidays={holidays}
            target={{ userId: member.userId, name: member.name, emailReady }}
            onSavingChange={setSavingShift}
          />
          <AvailabilityForms
            communityId={communityId}
            initialDate={member.today}
            timezone={member.timezone}
            overrides={[]}
            target={{ userId: member.userId, name: member.name, emailReady }}
          />
        </div>
      ) : (
        <p role="alert">Membro indisponível. Selecione outra pessoa.</p>
      )}
    </>
  );
}

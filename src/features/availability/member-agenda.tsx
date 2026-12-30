"use client";

import { useState, type ReactNode } from "react";
import { civilDateInTimeZone } from "@/lib/dates/civil-date";
import { ScheduleManager } from "./schedule-manager";
import { AvailabilityForms } from "./availability-forms";

type Member = { userId: string; name: string; timezone: string; active: boolean };
export type AgendaTarget = { userId: string; name: string; emailReady: boolean };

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
  const member = members.find((item) => item.userId === selected);
  const missing = members.filter((item) => !item.active).length;
  if (!members.length && !selected) return children;
  return (
    <>
      <section className="card agenda-target">
        <div className="field">
          <label htmlFor="agenda-member">Cadastrar na agenda de</label>
          <select id="agenda-member" value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Minha agenda</option>
            {members.map((item) => (
              <option key={item.userId} value={item.userId}>
                {item.name} · {item.active ? "Com escala" : "Sem escala ativa"}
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
      </section>
      {!selected ? (
        children
      ) : member ? (
        <div className="grid schedule-layout" key={selected}>
          <ScheduleManager
            communityId={communityId}
            initialDate={civilDateInTimeZone(new Date(), member.timezone)}
            holidays={holidays}
            schedules={[]}
            target={{ ...member, emailReady }}
          />
          <AvailabilityForms
            communityId={communityId}
            initialDate={civilDateInTimeZone(new Date(), member.timezone)}
            timezone={member.timezone}
            overrides={[]}
            target={{ ...member, emailReady }}
          />
        </div>
      ) : (
        <p role="alert">Membro indisponível. Selecione outra pessoa.</p>
      )}
    </>
  );
}

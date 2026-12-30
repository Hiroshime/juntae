import type { AgendaTarget } from "./member-agenda";

export function AgendaNotice({ target }: { target: AgendaTarget }) {
  return (
    <label className="toggle-row">
      <input type="checkbox" name="notify" disabled={!target.emailReady} />
      Avisar {target.name} por e-mail sobre o cadastro pela administração
    </label>
  );
}

export function agendaSuccess(
  target: AgendaTarget | undefined,
  original: string,
  result: { email?: string; warning?: string },
) {
  if (!target) return original;
  return `Registro salvo na agenda de ${target.name}. ${result.warning ?? (result.email === "SENT" ? "Aviso enviado por e-mail." : "")}`.trim();
}

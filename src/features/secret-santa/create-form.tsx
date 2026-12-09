"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { secretSantaSchema } from "@/lib/validation/secret-santa";
import { zonedDateTimeToUtc } from "@/lib/dates/civil-date";
import { secretSantaRequest } from "./request";

export function CreateSecretSantaForm({
  communityId,
  communitySlug,
  timezone,
}: {
  communityId: string;
  communitySlug: string;
  timezone: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [date, time] = String(form.get("registrationClosesAt") || "").split("T");
    let registrationClosesAt: string;
    try {
      if (!date || !time) throw new Error("INVALID_DATE");
      registrationClosesAt = zonedDateTimeToUtc(date, time, timezone).toISOString();
    } catch {
      setError("Confira a data e o horário de encerramento das inscrições.");
      return;
    }
    const parsed = secretSantaSchema.safeParse({
      title: String(form.get("title") || ""),
      description: String(form.get("description") || ""),
      registrationClosesAt,
      timezone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Confira os campos do amigo secreto.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await secretSantaRequest<{ draw: { id: string } }>(
        `/api/communities/${communityId}/secret-santas`,
        "POST",
        parsed.data,
      );
      router.push(`/app/${communitySlug}/randomizers/secret-santa/${result.draw.id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível criar o amigo secreto.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form secret-santa-create-form" onSubmit={submit}>
      <fieldset disabled={pending} className="secret-santa-fields">
        <legend className="sr-only">Criar amigo secreto</legend>
        <div className="field">
          <label htmlFor="secret-santa-title">Nome do amigo secreto</label>
          <input
            id="secret-santa-title"
            name="title"
            minLength={2}
            maxLength={160}
            required
            placeholder="Amigo secreto de Natal"
          />
        </div>
        <div className="field">
          <label htmlFor="secret-santa-description">Combinados (opcional)</label>
          <textarea
            id="secret-santa-description"
            name="description"
            rows={3}
            maxLength={5000}
            placeholder="Combine a entrega dos presentes e outras orientações."
          />
        </div>
        <div className="field">
          <label htmlFor="secret-santa-closes">Prazo de inscrição</label>
          <input
            id="secret-santa-closes"
            name="registrationClosesAt"
            type="datetime-local"
            aria-describedby="secret-santa-closes-help"
            required
          />
          <span className="field-help" id="secret-santa-closes-help">
            Data e horário em {timezone}. Após esse prazo, ninguém poderá entrar ou sair.
          </span>
        </div>
        <p className="small muted">
          Cada pessoa entra por conta própria. O sorteio exige pelo menos 2 participantes e pode ser
          feito pelo criador ou administrador quando as inscrições terminarem.
        </p>
        <p className="small muted">Criar o amigo secreto não inscreve você automaticamente.</p>
        <button className="button" type="submit">
          {pending ? "Criando…" : "Criar amigo secreto"}
        </button>
      </fieldset>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

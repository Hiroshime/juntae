"use client";

import { useId, useState, type ChangeEvent } from "react";
import { addCivilDays, civilDateInTimeZone } from "@/lib/dates/civil-date";
import { MAX_POLL_TXT_BYTES, parsePollOptionsTxt, validatePollTxtSelection } from "@/lib/polls/txt";

export function PollTxtImport({
  existing,
  occupiedCount = existing.length,
  isDate = false,
  timezone = "America/Sao_Paulo",
  disabled = false,
  onImport,
}: {
  existing: string[];
  occupiedCount?: number;
  isDate?: boolean;
  timezone?: string;
  disabled?: boolean;
  onImport: (labels: string[], file: File) => void | Promise<void>;
}) {
  const id = useId();
  const [selection, setSelection] = useState<{ file: File; labels: string[] } | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [exampleDates] = useState(() => {
    const today = civilDateInTimeZone(new Date(), timezone);
    return [addCivilDays(today, 1), addCivilDays(today, 7)];
  });
  const sample = isDate
    ? `# Uma data por linha (AAAA-MM-DD)\n${exampleDates.join("\n")}\n`
    : "# Uma opção por linha\nChurrasco\nMacarrão\nYakisoba\n";
  const busy = disabled || reading || saving;
  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    setSelection(null);
    setError("");
    setMessage("");
    if (!file) return;
    setReading(true);
    try {
      // Bound memory before reading; the server independently enforces this again on published polls.
      if (!file.size || file.size > MAX_POLL_TXT_BYTES)
        throw new Error("O arquivo TXT deve ter entre 1 byte e 64 KB.");
      const labels = parsePollOptionsTxt(
        new Uint8Array(await file.arrayBuffer()),
        file.name,
        isDate,
      );
      validatePollTxtSelection(labels, existing, occupiedCount, isDate, timezone);
      setSelection({ file, labels });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível ler o TXT.");
    } finally {
      setReading(false);
    }
  }
  async function apply() {
    if (!selection) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      validatePollTxtSelection(selection.labels, existing, occupiedCount, isDate, timezone);
      await onImport(selection.labels, selection.file);
      setMessage(`${selection.labels.length} ${isDate ? "data(s)" : "opção(ões)"} importada(s).`);
      setSelection(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível importar as opções.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="poll-txt-import">
      <summary>{isDate ? "Importar datas de TXT" : "Importar opções de TXT"}</summary>
      <p className="field-help">
        Arquivo .txt em UTF-8, até 64 KB. Escreva{" "}
        {isDate ? "uma data AAAA-MM-DD" : "uma opção (até 160 caracteres)"} por linha. Linhas vazias
        e comentários começando com # são ignorados. Até 20 opções por pergunta, contando as
        existentes.
      </p>
      <pre className="poll-txt-example">{sample}</pre>
      <a
        className="small"
        download={isDate ? "modelo-datas.txt" : "modelo-opcoes.txt"}
        href={`data:text/plain;charset=utf-8,${encodeURIComponent(sample)}`}
      >
        Baixar modelo TXT
      </a>
      <div className="field">
        <label htmlFor={id}>Arquivo TXT</label>
        <input
          id={id}
          type="file"
          accept=".txt,text/plain"
          disabled={busy}
          onChange={(event) => void read(event)}
        />
      </div>
      {reading && <p role="status">Lendo arquivo…</p>}
      {selection && (
        <div className="poll-txt-preview" aria-label="Prévia da importação TXT">
          <p>
            <strong>{selection.file.name}</strong> · {selection.labels.length}{" "}
            {isDate ? "datas" : "opções"}
          </p>
          <ol>
            {selection.labels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ol>
          <p className="field-help">
            As opções serão acrescentadas. As opções, fotos e votos existentes serão preservados.
          </p>
          <button
            className="button secondary"
            type="button"
            disabled={busy}
            onClick={() => void apply()}
          >
            {saving ? "Importando…" : "Confirmar importação"}
          </button>
          <button
            className="button ghost"
            type="button"
            disabled={busy}
            onClick={() => {
              setSelection(null);
              setError("");
            }}
          >
            Cancelar importação
          </button>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="small" role="status" aria-live="polite">
        {message}
      </p>
    </details>
  );
}

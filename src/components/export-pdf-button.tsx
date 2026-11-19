"use client";

import { useState } from "react";

export function ExportPdfButton({ href }: { href: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(href);
      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(result?.error || "Não foi possível exportar o PDF.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ||
        "resumo.pdf";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Falha ao baixar PDF. Tente novamente.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="export-pdf-action">
      <button
        className="button secondary"
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() => void download()}
      >
        {pending ? "Gerando PDF…" : "Exportar PDF"}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

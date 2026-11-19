import { civilDateInTimeZone, daysBetweenCivilDates, parseCivilDate } from "@/lib/dates/civil-date";

export const MAX_POLL_TXT_BYTES = 64 * 1024;
export const MAX_POLL_TXT_OPTIONS = 20;
const normalized = (label: string) => label.trim().toLocaleLowerCase("pt-BR");

export function parsePollOptionsTxt(bytes: Uint8Array, filename: string, isDate = false): string[] {
  if (!filename.toLowerCase().endsWith(".txt")) throw new Error("Selecione um arquivo .txt.");
  if (!bytes.length || bytes.byteLength > MAX_POLL_TXT_BYTES)
    throw new Error("O arquivo TXT deve ter entre 1 byte e 64 KB.");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Salve o TXT com codificação UTF-8 e tente novamente.");
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))
    throw new Error("O TXT contém caracteres inválidos. Salve como texto UTF-8.");
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const [index, raw] of text
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/)
    .entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const label = line.replace(/^(?:-|•)(?:\s+|$)/, "").trim();
    if (!label || label.length > 160)
      throw new Error(`Linha ${index + 1}: use de 1 a 160 caracteres por opção.`);
    if (isDate) {
      try {
        parseCivilDate(label);
      } catch {
        throw new Error(`Linha ${index + 1}: informe uma data válida no formato AAAA-MM-DD.`);
      }
    }
    if (seen.has(normalized(label)))
      throw new Error(`Linha ${index + 1}: a opção “${label}” está repetida no TXT.`);
    seen.add(normalized(label));
    labels.push(label);
    if (labels.length > MAX_POLL_TXT_OPTIONS)
      throw new Error("O TXT pode conter no máximo 20 opções por pergunta.");
  }
  if (!labels.length) throw new Error("O TXT não contém opções. Escreva uma opção por linha.");
  return labels;
}

export function validatePollTxtSelection(
  labels: string[],
  existing: string[],
  occupiedCount = existing.length,
  isDate = false,
  timezone = "America/Sao_Paulo",
  now = new Date(),
) {
  if (occupiedCount + labels.length > MAX_POLL_TXT_OPTIONS)
    throw new Error(
      `Esta pergunta aceita no máximo 20 opções; há espaço para ${Math.max(0, 20 - occupiedCount)}.`,
    );
  const seen = new Set(existing.filter(Boolean).map(normalized));
  for (const label of labels) {
    if (seen.has(normalized(label)))
      throw new Error(`A opção “${label}” já existe nesta pergunta.`);
    seen.add(normalized(label));
  }
  if (isDate) {
    const today = civilDateInTimeZone(now, timezone);
    const dates = [...existing, ...labels].filter(Boolean).sort();
    if (labels.some((label) => label < today))
      throw new Error("As datas importadas não podem estar no passado no fuso da votação.");
    if (daysBetweenCivilDates(dates[0], dates.at(-1)!) > 366)
      throw new Error("Todas as datas devem estar dentro de um intervalo de 367 dias.");
  }
}

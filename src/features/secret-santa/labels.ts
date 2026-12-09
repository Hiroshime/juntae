import type { SecretSantaSummary } from "@/lib/secret-santa";

export const secretSantaStatusLabels: Record<SecretSantaSummary["status"], string> = {
  OPEN: "Inscrições abertas",
  READY: "Inscrições encerradas",
  DRAWN: "Sorteio realizado",
};

export function secretSantaDate(value: string, timezone: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: timezone,
  }).format(new Date(value));
}

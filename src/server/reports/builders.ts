import type { PackingListDetail } from "@/server/services/packing-list-service";
import type { getCostShare } from "@/server/services/cost-share-service";
import type { EventAccountView } from "@/server/services/event-account-service";
import type { ReportSection } from "./document";

type CostShare = Awaited<ReturnType<typeof getCostShare>>;
const money = (value: number, currency: string) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value / 100);
const day = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`));

export function packingReportSections(list: PackingListDetail) {
  const groups = new Map<
    string,
    { name: string; contact: string; items: PackingListDetail["items"] }
  >();
  for (const item of list.items) {
    // Group labels belong to a particular contact; identical labels never merge different people.
    const key = JSON.stringify([item.responsibleUserId, item.responsibleLabel]);
    if (!groups.has(key))
      groups.set(key, {
        name: item.responsibleLabel || item.responsibleName || "A combinar",
        contact: item.responsibleUserId
          ? `Contato: ${item.responsibleName}${item.responsibleIsMember ? "" : " (saiu da comunidade)"}`
          : "Sem responsável definido",
        items: [],
      });
    groups.get(key)!.items.push(item);
  }
  const summary: ReportSection[] = [
    {
      title: "Conferência rápida",
      entries: [
        {
          label: list.items.length
            ? list.items
                .map((item) => `${item.name}${item.quantity ? ` (${item.quantity})` : ""}`)
                .join(", ")
            : "Nenhum item cadastrado.",
        },
      ],
    },
    {
      title: "Lista de itens",
      entries: [
        {
          label: list.closed ? "Lista fechada" : "Lista aberta — situação na emissão",
          text: `${list.items.length} itens · ${list.items.filter((i) => i.delivered).length} ${list.items.filter((i) => i.delivered).length === 1 ? "levado" : "levados"} · ${list.items.filter((i) => !i.responsibleUserId).length} a combinar${list.event ? `\nEvento: ${list.event.title}` : ""}`,
        },
        ...(list.description ? [{ label: "Descrição", text: list.description }] : []),
      ],
    },
    {
      title: "Quem leva o quê",
      entries: [...groups.values()].map((group) => ({
        label: group.name,
        text: `${group.contact}\n${group.items.map((item) => `${item.name}${item.quantity ? ` — ${item.quantity}` : ""} (${item.delivered ? "levado" : item.responsibleUserId ? "a levar" : "a combinar"})`).join("\n")}`,
      })),
    },
  ];
  const details: ReportSection[] = [...groups.values()].map((group) => ({
    title: group.name,
    entries: [
      { label: group.contact },
      ...group.items.map((item) => ({
        label: `${item.name} · ${item.delivered ? "Levado" : item.responsibleUserId ? "A levar" : "A combinar"}`,
        text: [
          `Quantidade: ${item.quantity || "não informada"}`,
          item.note ? `Observação: ${item.note}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      })),
    ],
  }));
  return { summary, details };
}

export function costShareReportSections(share: CostShare) {
  const m = (value: number) => money(value, share.currency);
  const centralized = share.event?.paymentTrackingEnabled;
  const summary: ReportSection[] = [
    {
      title: "Rateio",
      entries: [
        {
          label: `${share.status === "CLOSED" ? "Rateio fechado" : "Rateio aberto — situação na emissão"} · ${m(share.calculation.totalCents)}`,
          text: `${share.participants.length} participantes · ${share.expenses.length} compras${share.event ? `\nEvento: ${share.event.title}` : ""}\nAplicação: ${share.allocationType === "EVENT" ? "evento inteiro, conforme dias/noites" : share.allocationType === "DAY" ? `dia ${day(share.allocationDate!)}` : "pessoas selecionadas"}`,
        },
        ...(share.description ? [{ label: "Descrição", text: share.description }] : []),
        ...share.issues.map((issue) => ({ label: "Pendência", text: issue })),
      ],
    },
    {
      title: "Cotas e compras por pessoa",
      entries: share.calculation.balances.map((person) => ({
        label: person.name,
        text: `Cota: ${m(person.shareCents)} · Compras adiantadas: ${m(person.paidCents)}\n${centralized ? "Saldo deste rateio, antes do acerto na conta do evento" : "Saldo do rateio"}: ${person.balanceCents > 0 ? `crédito de ${m(person.balanceCents)}` : person.balanceCents < 0 ? `a pagar ${m(-person.balanceCents)}` : "zerado"}`,
      })),
    },
  ];
  // Group by identity: two buyers may have the same display name. Closed balances retain names.
  const buyers = new Map<
    string,
    { name: string; expenses: CostShare["expenses"]; totalCents: number }
  >();
  for (const expense of share.expenses) {
    let buyer = buyers.get(expense.payerId);
    if (!buyer) {
      buyer = {
        name:
          share.calculation.balances.find((person) => person.id === expense.payerId)?.name ||
          expense.payerName,
        expenses: [],
        totalCents: 0,
      };
      buyers.set(expense.payerId, buyer);
    }
    buyer.expenses.push(expense);
    buyer.totalCents += expense.amountCents;
  }
  const details: ReportSection[] = buyers.size
    ? [...buyers.values()].map((buyer) => ({
        title: `Compras de ${buyer.name}`,
        entries: [
          ...buyer.expenses.map((expense) => ({
            label: `${expense.description} · ${m(expense.amountCents)}`,
            text: `Data: ${day(expense.purchasedAt)}`,
          })),
          { label: `Total comprado: ${m(buyer.totalCents)}` },
        ],
      }))
    : [{ title: "Compras por pessoa", entries: [] }];
  if (share.periods.length)
    details.push({
      title: "Divisão por período",
      entries: share.periods.map((period) => ({
        label: `${period.label} · ${m(period.amountCents)}`,
        text: period.participants.length
          ? period.participants.map((p) => `${p.name}: ${m(p.shareCents)}`).join("\n")
          : "Sem participantes.",
      })),
    });
  details.push({
    title: "Orientação de acerto",
    entries: centralized
      ? [
          {
            label: "Acerto centralizado na conta do evento",
            text: "Consulte o saldo consolidado do evento: ele considera outras despesas, pagamentos, reembolsos e créditos do Fundão. Os saldos deste rateio não são cobranças adicionais.",
          },
        ]
      : share.issues.length
        ? [{ label: "Resolva as pendências antes de acertar os valores." }]
        : share.calculation.transfers.map((t) => ({
            label: `${t.fromName} → ${t.toName}: ${m(t.amountCents)}`,
            text: "Sugestão de transferência; não comprova pagamento realizado.",
          })),
  });
  return { summary, details };
}

export function accountReportSections(account: EventAccountView): {
  summary: ReportSection[];
  details: ReportSection[];
} {
  const s = account.summary;
  if (!s)
    return {
      summary: [
        {
          title: "Conta do evento",
          entries: [
            {
              label: "Controle de pagamentos desabilitado",
              text: `Custo estimado: ${money(account.billing.amountCents, account.billing.currency)}\nNão há acerto financeiro consolidado. Consulte os rateios relacionados separadamente.`,
            },
          ],
        },
      ],
      details: [
        {
          title: "Divisão do custo estimado",
          entries: account.billing.breakdown.map((period) => ({
            label: `${period.label}: ${money(period.amountCents, account.billing.currency)}`,
            text:
              period.participants
                .map((p) => `${p.name}: ${money(p.shareCents, account.billing.currency)}`)
                .join("\n") || "Sem participantes.",
          })),
        },
        ...account.billing.issues.map((issue) => ({
          title: "Pendência na divisão",
          entries: [{ label: issue }],
        })),
      ],
    };
  const m = (value: number) => money(value, s.currency);
  return {
    summary: [
      {
        title: "Resumo financeiro",
        entries: [
          {
            label: account.closedAt
              ? "Conta fechada — valores preservados no fechamento"
              : "Conta aberta — valores provisórios na emissão",
            text: `Custo do evento: ${m(s.eventCostCents)}\nDespesas dos rateios vinculados: ${m(s.sharesTotalCents)}\nCusto total do evento e rateios: ${m(s.totalCents)}\nCréditos do Fundão aplicados: ${m(s.fundCreditsTotalCents)}\nFalta receber dos participantes: ${m(s.pendingCents)}\nFalta reembolsar aos participantes: ${m(s.refundableCents)}${s.unallocatedCents ? `\nValor sem divisão: ${m(s.unallocatedCents)}` : ""}`,
          },
          ...account.issues.map((issue) => ({ label: "Pendência financeira", text: issue })),
        ],
      },
    ],
    details: [
      {
        title: "Conta por pessoa",
        entries: [
          {
            label: "Como ler esta conta",
            text: "+ aumenta o valor a pagar; − abate o valor a pagar.\nReembolsos já recebidos reduzem o crédito da pessoa. O resultado abaixo já considera todos os lançamentos.",
          },
          ...s.people.map((p) => ({
            label: p.name,
            text: [
              `Sua parte no custo do evento: + ${m(p.eventShareCents)}`,
              `Sua parte nas despesas dos rateios: + ${m(p.costSharesCents)}`,
              `Compras pagas por você nos rateios: − ${m(p.purchasesCents)}`,
              `Pagamentos realizados à organização: − ${m(p.receivedCents)}`,
              `Crédito do Fundão aplicado: − ${m(p.fundCreditCents)}`,
              `Reembolsos já recebidos por você: + ${m(p.refundedCents)}`,
            ].join("\n"),
            result:
              p.dueCents > 0
                ? `Falta pagar: ${m(p.dueCents)}`
                : p.dueCents < 0
                  ? `Tem a receber: ${m(-p.dueCents)}`
                  : "Quitado — não há valor a pagar ou a receber.",
          })),
        ],
      },
      {
        title: "Custo do evento por período",
        entries: s.periods.map((period) => ({
          label: `${period.label}: ${m(period.amountCents)}`,
          text:
            period.participants.map((p) => `${p.name}: ${m(p.shareCents)}`).join("\n") ||
            "Sem participantes.",
        })),
      },
      {
        title: "Rateios na composição da conta",
        entries: s.shares.map((share) => ({ label: `${share.title}: ${m(share.totalCents)}` })),
      },
      {
        title: "Histórico de pagamentos e reembolsos",
        entries: account.payments.map((payment) => ({
          label: `${payment.name} · ${payment.direction === "RECEIVED" ? "Pagamento à organização" : "Reembolso à pessoa"} · ${m(payment.amountCents)}${payment.voidedAt ? " · ANULADO" : ""}`,
          text: `Registrado por ${payment.recordedBy} em ${new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(payment.createdAt))}${payment.note ? `\nObservação: ${payment.note}` : ""}${payment.voidedAt ? `\nAnulado por ${payment.voidedBy}` : ""}`,
        })),
      },
      {
        title: "Créditos do Fundão",
        entries: account.fundCredits.map((credit) => ({
          label: `${credit.name}: ${m(credit.amountCents)}`,
          text: `Data: ${day(credit.effectiveDate)} · Registrado por ${credit.recordedBy}${credit.note ? `\nObservação: ${credit.note}` : ""}`,
        })),
      },
    ],
  };
}

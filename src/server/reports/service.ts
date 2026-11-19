import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError, assertFound } from "@/server/errors";
import { getPackingList } from "@/server/services/packing-list-service";
import { getCostShare } from "@/server/services/cost-share-service";
import { loadEventAccount } from "@/server/services/event-account-service";
import { accountReportSections, costShareReportSections, packingReportSections } from "./builders";
import type { CommunityReport, ReportSection } from "./document";

export type ReportKind = "packing-lists" | "cost-shares" | "events";
export async function loadCommunityReport(
  userId: string,
  communityId: string,
  kind: ReportKind,
  id: string,
): Promise<CommunityReport> {
  return prisma.$transaction(
    async (db) => {
      // Authorization is rechecked for every download, including after membership revocation.
      const member = assertFound(
        await db.communityMember.findUnique({
          where: { communityId_userId: { communityId, userId } },
          select: { community: { select: { name: true } } },
        }),
        "Você não participa desta comunidade.",
      );
      const base = { community: member.community.name, generatedAt: new Date() };
      if (kind === "packing-lists") {
        const list = await getPackingList(userId, communityId, id, db);
        if (!list.closed)
          throw new AppError("Feche a lista antes de exportar o PDF.", 409, "REPORT_NOT_CLOSED");
        return {
          ...base,
          title: list.title,
          category: "Lista de itens",
          ...packingReportSections(list),
        };
      }
      if (kind === "cost-shares") {
        const share = await getCostShare(userId, communityId, id, db);
        if (share.status !== "CLOSED")
          throw new AppError("Feche o rateio antes de exportar o PDF.", 409, "REPORT_NOT_CLOSED");
        return {
          ...base,
          title: share.title,
          category: "Rateio",
          ...costShareReportSections(share),
        };
      }
      const event = assertFound(
        await db.event.findFirst({
          where: { id, communityId },
          select: {
            title: true,
            description: true,
            startsAt: true,
            endsAt: true,
            allDay: true,
            timezone: true,
            locationName: true,
            status: true,
            accountClosedAt: true,
            rsvps: {
              orderBy: { userId: "asc" },
              select: {
                status: true,
                attendingSpecificDays: true,
                attendanceDays: { orderBy: { date: "asc" }, select: { date: true } },
                user: {
                  select: {
                    name: true,
                    memberships: { where: { communityId }, select: { displayName: true } },
                  },
                },
              },
            },
          },
        }),
        "Evento não encontrado.",
      );
      if (event.status !== "COMPLETED" && !event.accountClosedAt)
        throw new AppError(
          "Conclua o evento ou feche sua conta antes de exportar o PDF.",
          409,
          "REPORT_NOT_CLOSED",
        );
      const account = await loadEventAccount(db, userId, communityId, id);
      const financial = accountReportSections(account);
      const dateFormat = new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "long",
        ...(event.allDay ? {} : { timeStyle: "short" }),
        timeZone: event.timezone,
      });
      const end = event.endsAt && new Date(event.endsAt.getTime() - (event.allDay ? 1 : 0));
      const summary: ReportSection[] = [
        {
          title: "Evento",
          entries: [
            {
              label:
                event.status === "COMPLETED"
                  ? "Evento concluído"
                  : "Conta fechada; evento ainda não concluído",
              text: `${dateFormat.format(event.startsAt)}${end ? ` até ${dateFormat.format(end)}` : ""} (${event.timezone})${event.locationName ? `\nLocal: ${event.locationName}` : ""}${event.description ? `\n${event.description}` : ""}`,
            },
            {
              label: "Presenças informadas",
              text: `${event.rsvps.filter((p) => p.status === "GOING").length} vão · ${event.rsvps.filter((p) => p.status === "MAYBE").length} talvez · ${event.rsvps.filter((p) => p.status === "NOT_GOING").length} não vão\nConfirmação de presença não comprova comparecimento.`,
            },
          ],
        },
        ...financial.summary,
      ];
      const labels = { GOING: "Vou", MAYBE: "Talvez", NOT_GOING: "Não vou" };
      const details: ReportSection[] = [
        {
          title: "Participantes e respostas",
          entries: event.rsvps.map((p) => ({
            label: `${p.user.memberships[0]?.displayName || p.user.name} · ${labels[p.status]}`,
            text: p.attendingSpecificDays
              ? `Dias informados: ${p.attendanceDays.map((d) => d.date.toISOString().slice(0, 10).split("-").reverse().join("/")).join(", ")}`
              : "Evento inteiro",
          })),
        },
        ...financial.details,
      ];
      // No UI pagination: the export includes every related list and cost share in this snapshot.
      const shares = await db.costShare.findMany({
        where: { communityId, eventId: id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true },
      });
      for (const source of shares) {
        const share = await getCostShare(userId, communityId, source.id, db);
        const sections = costShareReportSections(share);
        summary.push({ title: `Rateio: ${share.title}`, entries: sections.summary[0].entries });
        details.push(
          ...[...sections.summary.slice(1), ...sections.details].map((section) => ({
            ...section,
            title: `${share.title} — ${section.title}`,
          })),
        );
      }
      const lists = await db.packingList.findMany({
        where: { communityId, eventId: id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true },
      });
      for (const source of lists) {
        const list = await getPackingList(userId, communityId, source.id, db);
        const sections = packingReportSections(list);
        summary.push(
          ...sections.summary.map((section) => ({
            ...section,
            title: `${list.title} — ${section.title}`,
          })),
        );
        details.push(
          ...sections.details.map((section) => ({
            ...section,
            title: `${list.title} — ${section.title}`,
          })),
        );
      }
      if (!lists.length)
        summary.push({
          title: "Listas relacionadas",
          entries: [{ label: "Nenhuma lista vinculada ao evento." }],
        });
      return { ...base, title: event.title, category: "Evento", summary, details };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30_000 },
  );
}

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { PDFDocument } from "pdf-lib";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

test("fecha lista e rateio, baixa três PDFs e trata reabertura sem navegar para erro", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const db = new PrismaClient();
  const suffix = randomUUID();
  const users = await Promise.all(
    ["Luiz", "Kelvin"].map(async (name) =>
      db.user.create({
        data: {
          name,
          email: `pdf-browser-${name.toLowerCase()}-${suffix}@test.local`,
          passwordHash: await hash("senha-pdf-testes", 4),
        },
      }),
    ),
  );
  let communityId: string | undefined;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const community = await db.community.create({
      data: {
        name: "Chácara com os amigos",
        slug: `pdf-browser-${suffix}`,
        createdById: users[0].id,
        members: {
          create: users.map((user, i) => ({ userId: user.id, role: i ? "MEMBER" : "OWNER" })),
        },
      },
    });
    communityId = community.id;
    const event = await db.event.create({
      data: {
        title: "Fim de semana na chácara",
        description: "Café da manhã e passeio",
        communityId,
        createdById: users[0].id,
        startsAt: new Date("2026-11-20T18:00:00Z"),
        endsAt: new Date("2026-11-22T15:00:00Z"),
        status: "COMPLETED",
        estimatedCost: 1200,
        rsvps: { create: users.map((user) => ({ userId: user.id, status: "GOING" })) },
      },
    });
    const list = await db.packingList.create({
      data: {
        title: "Café da manhã",
        description: "Combinados para o fim de semana",
        eventId: event.id,
        communityId,
        createdById: users[0].id,
        items: {
          create: [
            {
              createdById: users[0].id,
              name: "Café",
              quantity: "500 g",
              responsibleUserId: users[0].id,
              responsibleLabel: "Luiz e Ana",
              delivered: true,
              note: "Já está na cozinha.",
            },
            {
              createdById: users[0].id,
              name: "Leite",
              quantity: "2 litros",
              responsibleUserId: users[0].id,
              responsibleLabel: "Luiz e Ana",
              note: "Sem lactose.",
            },
            {
              createdById: users[0].id,
              name: "Pão de queijo",
              quantity: "1 kg",
              responsibleUserId: users[1].id,
            },
            {
              createdById: users[0].id,
              name: "Gelo",
              quantity: "2 sacos",
              note: "Ainda precisamos combinar.",
            },
          ],
        },
      },
    });
    const share = await db.costShare.create({
      data: {
        communityId,
        eventId: event.id,
        createdById: users[0].id,
        title: "Compras do café",
        participants: { create: users.map((user) => ({ userId: user.id })) },
        expenses: {
          create: [
            { payerId: users[0].id, description: "Café", amount: 35 },
            { payerId: users[1].id, description: "Pão de queijo", amount: 40 },
            { payerId: users[0].id, description: "Leite", amount: 25 },
          ].map((expense, index) => ({
            ...expense,
            createdById: users[0].id,
            purchasedAt: new Date(`2026-11-${20 + index}`),
          })),
        },
      },
    });
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `pdf-browser-${suffix}` });
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(users[0].email);
    await page.getByLabel("Senha", { exact: true }).fill("senha-pdf-testes");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/app/);
    const download = async (filename: string) => {
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
      const file = await pending;
      expect(await file.failure()).toBeNull();
      expect(file.suggestedFilename()).toMatch(/\.pdf$/);
      const path = test.info().outputPath(filename);
      await file.saveAs(path);
      const bytes = await readFile(path);
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(2);
    };
    await page.goto(`/app/${community.slug}/packing-lists/${list.id}`);
    await expect(page.getByRole("button", { name: "Exportar PDF", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Fechar lista", exact: true }).click();
    await expect(page.getByRole("button", { name: "Exportar PDF", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: test.info().outputPath("lista-fechada-mobile.png"),
      fullPage: true,
    });
    await download("lista-cafe.pdf");
    // Another tab/organizer can reopen after the button was rendered. Show the API error in place.
    await db.packingList.update({ where: { id: list.id }, data: { closed: false } });
    await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
    await expect(page.locator(".export-pdf-action").getByRole("alert")).toContainText(
      "Feche a lista",
    );
    await page.goto(`/app/${community.slug}/cost-shares/${share.id}`);
    await expect(page.getByRole("button", { name: "Exportar PDF", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Fechar rateio", exact: true }).click();
    await expect(page.getByRole("button", { name: "Exportar PDF", exact: true })).toBeVisible();
    await download("rateio-cafe.pdf");
    await page.goto(`/app/${community.slug}/events/${event.id}`);
    await expect(page.getByRole("button", { name: "Exportar PDF", exact: true })).toBeVisible();
    await download("evento-chacara.pdf");
    expect(errors).toEqual([]);
  } finally {
    if (communityId) await db.community.delete({ where: { id: communityId } });
    await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    await db.$disconnect();
  }
});

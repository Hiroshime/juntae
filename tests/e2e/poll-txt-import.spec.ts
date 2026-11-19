import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { addCivilDays, civilDateInTimeZone } from "../../src/lib/dates/civil-date";

test("TXT na criação, prévia, preservação de álbum e lote em pergunta publicada", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const db = new PrismaClient();
  const suffix = randomUUID();
  const user = await db.user.create({
    data: {
      name: "Luiz",
      email: `txt-browser-${suffix}@test.local`,
      passwordHash: await hash("senha-txt-browser", 4),
    },
  });
  let communityId: string | undefined;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const community = await db.community.create({
      data: {
        name: "Refeições",
        slug: `txt-browser-${suffix}`,
        createdById: user.id,
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    communityId = community.id;
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `txt-browser-${suffix}` });
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Senha", { exact: true }).fill("senha-txt-browser");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/app/);
    await page.goto(`/app/${community.slug}/polls/new`);
    await page.getByLabel("Título", { exact: true }).fill("Refeições do passeio");
    await page.getByLabel("Tipo de votação").selectOption("GROUPED");
    const lunch = page.getByRole("group", { name: "Pergunta 1", exact: true });
    const dinner = page.getByRole("group", { name: "Pergunta 2", exact: true });
    await lunch.getByLabel("Título da pergunta").fill("Almoço");
    await dinner.getByLabel("Título da pergunta").fill("Jantar");
    await lunch.getByLabel("Opção 1", { exact: true }).fill("Churrasco");
    const original = lunch.locator(".poll-option-editor").first();
    await original.getByText("Adicionar álbum, descrição, página ou local").click();
    await original.getByLabel("Descrição da opção").fill("Carne e acompanhamentos");
    await original.getByLabel("Fotos do álbum").setInputFiles({
      name: "churrasco.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    const lunchImport = lunch.locator(".poll-txt-import");
    await lunchImport.getByText("Importar opções de TXT", { exact: true }).click();
    await lunchImport.getByLabel("Arquivo TXT").setInputFiles({
      name: "almoco.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("# Almoço\r\nMacarrão\r\nYakisoba\r\n"),
    });
    await expect(lunchImport.getByLabel("Prévia da importação TXT")).toContainText("Yakisoba");
    await expect(lunch.getByLabel("Opção 2", { exact: true })).toHaveValue("");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: test.info().outputPath("previa-txt-mobile.png"),
      fullPage: true,
    });
    await lunchImport.getByRole("button", { name: "Confirmar importação", exact: true }).click();
    await expect(lunch.getByLabel("Opção 2", { exact: true })).toHaveValue("Macarrão");
    await expect(lunch.getByLabel("Opção 3", { exact: true })).toHaveValue("Yakisoba");
    await expect(original.getByLabel("Descrição da opção")).toHaveValue("Carne e acompanhamentos");
    await expect(
      original.getByRole("button", { name: "Remover foto churrasco.png" }),
    ).toBeVisible();
    const dinnerImport = dinner.locator(".poll-txt-import");
    await dinnerImport.getByText("Importar opções de TXT", { exact: true }).click();
    await dinnerImport.getByLabel("Arquivo TXT").setInputFiles({
      name: "jantar.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Pizza\nPizza"),
    });
    await expect(dinnerImport.getByRole("alert")).toContainText("repetida");
    await expect(dinner.getByLabel("Opção 1", { exact: true })).toHaveValue("");
    await dinnerImport.getByLabel("Arquivo TXT").setInputFiles({
      name: "jantar.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Pizza\nCachorro-quente"),
    });
    await dinnerImport.getByRole("button", { name: "Confirmar importação", exact: true }).click();
    await page.getByRole("button", { name: "Criar votação", exact: true }).click();
    await expect(page).toHaveURL(/\/polls\/[0-9a-f-]+$/);
    const pollId = page.url().split("/").at(-1)!;
    const publishedLunch = page.getByRole("region", { name: "Pergunta: Almoço", exact: true });
    await publishedLunch.getByLabel("Votar em Churrasco").check();
    await publishedLunch.getByRole("button", { name: "Registrar voto", exact: true }).click();
    await expect(
      publishedLunch.getByRole("button", { name: "Atualizar voto", exact: true }),
    ).toBeVisible();
    await publishedLunch.locator(".poll-add-option > summary").click();
    const publishedImport = publishedLunch.locator(".poll-txt-import");
    await publishedImport.getByText("Importar opções de TXT", { exact: true }).click();
    await publishedImport.getByLabel("Arquivo TXT").setInputFiles({
      name: "novas.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Risoto\nLasanha"),
    });
    await publishedImport
      .getByRole("button", { name: "Confirmar importação", exact: true })
      .click();
    await expect(publishedLunch.getByLabel("Votar em Risoto")).toBeVisible();
    await expect(publishedLunch.getByLabel("Votar em Churrasco")).toBeChecked();
    const poll = await db.poll.findUniqueOrThrow({
      where: { id: pollId },
      include: { options: { include: { votes: true, images: true } } },
    });
    expect(poll.options.find((o) => o.label === "Churrasco")?.votes).toHaveLength(1);
    expect(poll.options.find((o) => o.label === "Churrasco")?.images).toHaveLength(1);
    expect(poll.options).toHaveLength(7);
    expect(errors).toEqual([]);
  } finally {
    if (communityId) await db.community.delete({ where: { id: communityId } });
    await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
});

test("TXT em escolha simples e datas mantém prévia e permite editar antes de publicar", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const db = new PrismaClient();
  const suffix = randomUUID();
  const user = await db.user.create({
    data: {
      name: "Kelvin",
      email: `txt-dates-${suffix}@test.local`,
      passwordHash: await hash("senha-txt-browser", 4),
    },
  });
  let communityId: string | undefined;
  try {
    const community = await db.community.create({
      data: {
        name: "Passeios",
        slug: `txt-dates-${suffix}`,
        createdById: user.id,
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    communityId = community.id;
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `txt-dates-${suffix}` });
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Senha", { exact: true }).fill("senha-txt-browser");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/app/);
    await page.goto(`/app/${community.slug}/polls/new`);
    await page.getByLabel("Título", { exact: true }).fill("Destino");
    const importer = page.locator(".poll-txt-import");
    await importer.getByText("Importar opções de TXT", { exact: true }).click();
    await importer.getByLabel("Arquivo TXT").setInputFiles({
      name: "destinos.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Praia\nChácara"),
    });
    await importer.getByRole("button", { name: "Confirmar importação", exact: true }).click();
    await page.getByLabel("Opção 2", { exact: true }).fill("Parque");
    await page.getByRole("button", { name: "Criar votação", exact: true }).click();
    await expect(page).toHaveURL(/\/polls\/[0-9a-f-]+$/);
    await expect(page.getByLabel("Votar em Parque")).toBeVisible();
    await page.goto(`/app/${community.slug}/polls/new`);
    await page.getByLabel("Título", { exact: true }).fill("Quando vamos?");
    await page.getByLabel("Tipo de votação").selectOption("DATE_OPTIONS");
    const today = civilDateInTimeZone(new Date(), "America/Sao_Paulo");
    const dates = [addCivilDays(today, 30), addCivilDays(today, 31)];
    await importer.getByText("Importar datas de TXT", { exact: true }).click();
    await importer.getByLabel("Arquivo TXT").setInputFiles({
      name: "datas.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(dates.join("\n")),
    });
    await importer.getByRole("button", { name: "Confirmar importação", exact: true }).click();
    await expect(page.getByLabel("Data adicional 1", { exact: true })).toHaveValue(dates[0]);
    await expect(page.getByLabel("Data adicional 2", { exact: true })).toHaveValue(dates[1]);
    await page.getByRole("button", { name: "Criar votação", exact: true }).click();
    await expect(page).toHaveURL(/\/polls\/[0-9a-f-]+$/);
    const pollId = page.url().split("/").at(-1)!;
    const stored = await db.pollOption.findMany({ where: { pollId } });
    for (const date of dates)
      expect(stored.some((o) => o.dateValue?.toISOString().slice(0, 10) === date)).toBe(true);
  } finally {
    if (communityId) await db.community.delete({ where: { id: communityId } });
    await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
});

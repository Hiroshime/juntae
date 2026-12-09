import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { addCivilDays, civilDateInTimeZone } from "../../src/lib/dates/civil-date";

const password = "senha-amigo-secreto-e2e";
async function login(page: Page, email: string, suffix: string) {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `secret-santa-browser-${suffix}` });
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/app/);
}
async function captureFromTop(page: Page, filename: string) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  await page.waitForFunction(() => window.scrollY === 0);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.screenshot({ path: test.info().outputPath(filename), fullPage: true });
}

function assertPrivateDto(draw: Record<string, unknown>) {
  const serialized = JSON.stringify(draw);
  for (const key of ["pairs", "assignments", "giverId", "recipientId"])
    expect(serialized).not.toContain(`"${key}"`);
}

async function fixtures(db: PrismaClient, suffix: string) {
  const passwordHash = await hash(password, 4);
  const users = await Promise.all(
    ["Organizadora", "Criador", "Participante"].map((name) =>
      db.user.create({
        data: {
          name,
          email: `secret-santa-${name.toLowerCase()}-${suffix}@test.local`,
          passwordHash,
        },
      }),
    ),
  );
  const community = await db.community.create({
    data: {
      name: "Amigos do Natal",
      slug: `secret-santa-browser-${suffix}`,
      createdById: users[0].id,
      members: {
        create: users.map((user, index) => ({
          userId: user.id,
          role: index === 0 ? "OWNER" : "MEMBER",
        })),
      },
    },
  });
  return { users, community };
}

test("amigo secreto: inscrição, resultado individual e revelação administrativa somente após confirmar", async ({
  browser,
  page,
}) => {
  test.setTimeout(180_000);
  const db = new PrismaClient();
  const suffix = randomUUID();
  const { users, community } = await fixtures(db, suffix);
  const adminContext = await browser.newContext({ baseURL: "http://127.0.0.1:3100" });
  const memberContext = await browser.newContext({ baseURL: "http://127.0.0.1:3100" });
  const adminPage = await adminContext.newPage();
  const memberPage = await memberContext.newPage();
  const errors: string[] = [];
  for (const current of [page, adminPage, memberPage])
    current.on("pageerror", (error) => errors.push(error.message));
  try {
    await login(page, users[1].email, `${suffix}-creator`);
    await page.goto(`/app/${community.slug}/randomizers`);
    await page
      .getByRole("link", { name: /amigo secreto/i })
      .first()
      .click();
    await expect(page).toHaveURL(`/app/${community.slug}/randomizers/secret-santa`);
    await page.getByLabel("Nome do amigo secreto", { exact: true }).fill("Presentes da turma");
    const tomorrow = addCivilDays(civilDateInTimeZone(new Date(), "America/Sao_Paulo"), 1);
    await page.getByLabel("Prazo de inscrição", { exact: true }).fill(`${tomorrow}T18:00`);
    await page.setViewportSize({ width: 390, height: 844 });
    await captureFromTop(page, "amigo-secreto-criacao-mobile.png");
    await page.getByRole("button", { name: "Criar amigo secreto", exact: true }).click();
    await expect(page).toHaveURL(/\/randomizers\/secret-santa\/[0-9a-f-]+$/);
    const drawId = page.url().split("/").at(-1)!;
    const path = `/app/${community.slug}/randomizers/secret-santa/${drawId}`;
    const api = `/api/communities/${community.id}/secret-santas/${drawId}`;
    await page.getByRole("button", { name: "Vou participar", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Sair do amigo secreto", exact: true }),
    ).toBeVisible();
    await login(adminPage, users[0].email, `${suffix}-admin`);
    await login(memberPage, users[2].email, `${suffix}-member`);
    for (const current of [adminPage, memberPage]) {
      await current.goto(path);
      await current.getByRole("button", { name: "Vou participar", exact: true }).click();
      await expect(
        current.getByRole("button", { name: "Sair do amigo secreto", exact: true }),
      ).toBeVisible();
    }
    expect(await db.secretSantaParticipant.count({ where: { drawId } })).toBe(3);
    await page.reload();
    await captureFromTop(page, "amigo-secreto-inscricoes-mobile.png");
    await db.secretSantaDraw.update({
      where: { id: drawId },
      data: { registrationClosesAt: new Date(Date.now() - 1000) },
    });
    await page.reload();
    await expect(page.getByRole("button", { name: "Vou participar", exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Sair do amigo secreto", exact: true }),
    ).toHaveCount(0);
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("button", { name: "Sortear", exact: true }).click();
    expect(await db.secretSantaAssignment.count({ where: { drawId } })).toBe(0);
    page.once("dialog", (dialog) => dialog.accept());
    const drawResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith(`${api}/draw`) && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Sortear", exact: true }).click();
    expect((await drawResponse).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Você tirou", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ver lista completa", exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: "Sortear", exact: true })).toHaveCount(0);
    const people = await db.secretSantaParticipant.findMany({ where: { drawId } });
    const assignments = await db.secretSantaAssignment.findMany({ where: { drawId } });
    expect(assignments).toHaveLength(3);
    expect(new Set(assignments.map((pair) => pair.recipientId)).size).toBe(3);
    expect(assignments.every((pair) => pair.giverId !== pair.recipientId)).toBe(true);
    for (const [current, actor] of [
      [page, users[1]],
      [adminPage, users[0]],
      [memberPage, users[2]],
    ] as const) {
      await current.goto(path);
      await expect(current.getByRole("heading", { name: "Você tirou", exact: true })).toBeVisible();
      const response = await current.request.get(api);
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      const dto = (await response.json()).draw;
      assertPrivateDto(dto);
      const own = people.find((person) => person.userId === actor.id)!;
      const recipientId = assignments.find((pair) => pair.giverId === own.id)!.recipientId;
      expect(dto.myRecipient.id).toBe(recipientId);
      expect(dto.myRecipient.name).toBe(people.find((person) => person.id === recipientId)!.name);
      const html = await current.content();
      expect(html).not.toContain('\\"pairs\\":');
      expect(html).not.toContain('\\"assignments\\":');
      await expect(
        current.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
      ).toHaveCount(0);
    }
    await expect(
      memberPage.getByRole("button", { name: "Ver lista completa", exact: true }),
    ).toHaveCount(0);
    let reveals = 0;
    adminPage.on("request", (request) => {
      if (request.url().endsWith(`${api}/reveal`) && request.method() === "POST") reveals++;
    });
    adminPage.once("dialog", (dialog) => dialog.dismiss());
    await adminPage.getByRole("button", { name: "Ver lista completa", exact: true }).click();
    expect(reveals).toBe(0);
    await expect(
      adminPage.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
    ).toHaveCount(0);
    adminPage.once("dialog", (dialog) => dialog.accept());
    const revealResponse = adminPage.waitForResponse(
      (response) =>
        response.url().endsWith(`${api}/reveal`) && response.request().method() === "POST",
    );
    await adminPage.getByRole("button", { name: "Ver lista completa", exact: true }).click();
    expect((await revealResponse).status()).toBe(200);
    expect(reveals).toBe(1);
    await expect(
      adminPage.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
    ).toBeVisible();
    await adminPage.getByRole("button", { name: "Ocultar lista completa", exact: true }).click();
    await expect(
      adminPage.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
    ).toHaveCount(0);
    await adminPage.reload();
    await expect(
      adminPage.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
    ).toHaveCount(0);
    await adminPage.setViewportSize({ width: 390, height: 844 });
    expect(await adminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page: adminPage }).analyze()).violations).toEqual([]);
    await captureFromTop(adminPage, "amigo-secreto-mobile.png");
    // Reuse the App Router segment while A's list is open: B must not inherit private state.
    const second = await db.secretSantaDraw.create({
      data: {
        communityId: community.id,
        createdById: users[1].id,
        createdByName: users[1].name,
        title: "Outro amigo secreto",
        timezone: "America/Sao_Paulo",
        registrationClosesAt: new Date(Date.now() - 1000),
        drawnAt: new Date(),
        participants: {
          create: users.map((user) => ({
            userId: user.id,
            name: `${user.name} no segundo sorteio`,
          })),
        },
      },
      include: { participants: true },
    });
    await db.secretSantaAssignment.createMany({
      data: second.participants.map((person, index) => ({
        drawId: second.id,
        giverId: person.id,
        recipientId: second.participants[(index + 1) % second.participants.length].id,
      })),
    });
    const administratorIndex = second.participants.findIndex(
      (person) => person.userId === users[0].id,
    );
    const expectedRecipient =
      second.participants[(administratorIndex + 1) % second.participants.length];
    adminPage.once("dialog", (dialog) => dialog.accept());
    await adminPage.getByRole("button", { name: "Ver lista completa", exact: true }).click();
    await expect(
      adminPage.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
    ).toBeVisible();
    const secondPath = `/app/${community.slug}/randomizers/secret-santa/${second.id}`;
    await adminPage.evaluate((destination) => {
      const appWindow = window as typeof window & {
        next: { router: { push: (url: string) => void } };
      };
      appWindow.next.router.push(destination);
    }, secondPath);
    await expect(adminPage).toHaveURL(secondPath);
    await expect(
      adminPage.getByRole("heading", { name: "Outro amigo secreto", exact: true }),
    ).toBeVisible();
    await expect(
      adminPage.getByRole("region", { name: "Lista completa do amigo secreto", exact: true }),
    ).toHaveCount(0);
    await expect(adminPage.locator(".secret-santa-recipient")).toHaveText(expectedRecipient.name);
    expect(errors).toEqual([]);
  } finally {
    await adminContext.close();
    await memberContext.close();
    await db.community.delete({ where: { id: community.id } });
    await db.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
    await db.$disconnect();
  }
});

test("a página aberta encerra as inscrições e libera Sortear quando chega o prazo", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const db = new PrismaClient();
  const suffix = randomUUID();
  const { users, community } = await fixtures(db, suffix);
  try {
    const draw = await db.secretSantaDraw.create({
      data: {
        communityId: community.id,
        createdById: users[1].id,
        createdByName: users[1].name,
        title: "Prazo em tela aberta",
        registrationClosesAt: new Date(Date.now() + 60_000),
        timezone: "America/Sao_Paulo",
        participants: {
          create: users.slice(1).map((user) => ({ userId: user.id, name: user.name })),
        },
      },
    });
    await login(page, users[1].email, suffix);
    const path = `/app/${community.slug}/randomizers/secret-santa/${draw.id}`;
    await page.goto(path);
    await expect(
      page.getByRole("button", { name: "Sair do amigo secreto", exact: true }),
    ).toBeVisible();
    await db.secretSantaDraw.update({
      where: { id: draw.id },
      data: { registrationClosesAt: new Date(Date.now() + 3000) },
    });
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Sair do amigo secreto", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Sortear", exact: true })).toBeEnabled({
      timeout: 15_000,
    });
    await expect(
      page.getByRole("button", { name: "Sair do amigo secreto", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Vou participar", exact: true })).toHaveCount(0);
  } finally {
    await db.community.delete({ where: { id: community.id } });
    await db.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
    await db.$disconnect();
  }
});

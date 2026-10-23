import { expect, test } from "@playwright/test";
import { DEBUG_LEVELS } from "../src/app/debug-levels/catalog.js";

test("debug topic and levels open from the main game with six generated alpha portraits", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTestId("open-debug-levels").click();
  await expect(page).toHaveURL(/debug.html/);
  await page.getByTestId("debug-topic-rulers").click();
  await expect(page.locator(".debug-portrait-gallery img")).toHaveCount(6);
  await expect
    .poll(() =>
      page
        .locator(".debug-portrait-gallery img")
        .evaluateAll((images) =>
          images.every((image) => (image as HTMLImageElement).naturalWidth === 1254),
        ),
    )
    .toBe(true);
  await expect(page.locator(".debug-level")).toHaveCount(3);
  await page.screenshot({ path: "test-results/debug-levels-library.png", fullPage: true });
});

for (const level of DEBUG_LEVELS) {
  test(`debug level ${level.id} supports corrections, completion and replay`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/debug.html#${level.id}`);
    await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(
      level.cards.length,
    );
    for (const [index, card] of level.cards.entries()) {
      await page.locator(`[data-card-id="${card.id}"]`).focus();
      await page.keyboard.press("Enter");
      const wrong = level.categories.find((category) => category.id !== card.correctCategoryId);
      await page
        .locator(`[data-destination-id="${index === 0 ? wrong?.id : card.correctCategoryId}"]`)
        .click();
    }
    await page.getByTestId("check-session").click();
    await expect(page.getByTestId("gameplay-status")).toContainText("Нужно поправить: 1");
    const first = level.cards[0];
    if (!first) throw new Error("Missing first ruler");
    await page.locator(`[data-card-id="${first.id}"]`).focus();
    await page.keyboard.press("Enter");
    await page.locator(`[data-destination-id="${first.correctCategoryId}"]`).click();
    await page.getByTestId("check-session").click();
    await expect(page.getByTestId("gameplay-result")).toBeVisible();
    await expect(page.getByTestId("gameplay-completion")).not.toBeEmpty();
    expect(
      await page.evaluate(() => localStorage.getItem("sortoria.debug.rulers.progress.v1")),
    ).toContain(level.id);
    expect(await page.evaluate(() => localStorage.getItem("sortoria.progress.primary"))).toBeNull();
    await page.getByTestId("replay-session").click();
    await expect(page.getByTestId("gameplay-result")).toBeHidden();
    await expect(page.locator(".table-container--tray [data-card-id]")).toHaveCount(
      level.cards.length,
    );
  });
}

test("mobile portrait level keeps controls visible, persists physics and restores its session", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/debug.html#debug_rulers_eras");
  await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(6);
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth > innerWidth,
    y: document.documentElement.scrollHeight > innerHeight,
  }));
  expect(overflow).toEqual({ x: false, y: false });
  await page.getByLabel("Края мира").selectOption("bounce");
  await page.screenshot({ path: "test-results/debug-levels-mobile.png" });
  await page.locator('[data-card-id="debug_cleopatra"]').focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-destination-id="debug_ancient_world"]').click();
  await page.getByRole("button", { name: "← Уровни" }).click();
  await page.getByTestId("debug_rulers_eras").click();
  await expect(
    page.locator('[data-cards-for="debug_ancient_world"] [data-card-id="debug_cleopatra"]'),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Заново", exact: true }).click();
  await expect(page.locator(".table-container--tray [data-card-id]")).toHaveCount(6);
  await page.reload();
  await expect(page.getByLabel("Края мира")).toHaveValue("bounce");
});

test("Escape closes card movement before returning to level selection", async ({ page }) => {
  await page.goto("/debug.html#debug_rulers_eras");
  await page.locator('[data-card-id="debug_caesar"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("accessible-move")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("accessible-move")).toBeHidden();
  await expect(page).toHaveURL(/#debug_rulers_eras$/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#rulers$/);
});

for (const mode of ["return", "bounce"]) {
  test(`portraits stay upright without captions during ${mode} throws`, async ({ page }) => {
    await page.clock.install();
    await page.goto("/debug.html#debug_rulers_eras");
    await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(6);
    await expect(page.getByLabel("Вращение портретов")).not.toBeChecked();
    await expect(page.locator('[data-card-id="debug_cleopatra"] .table-card__label')).toBeHidden();
    await page.getByLabel("Края мира").selectOption(mode);
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('[data-card-id="debug_cleopatra"]');
      if (!card) throw new Error("Missing portrait");
      card.style.setProperty("--card-z", "100");
      const r = card.getBoundingClientRect();
      const y = r.y + r.height * 0.45;
      for (const [type, x, time] of [
        ["pointerdown", r.x + r.width / 2, 1000],
        ["pointermove", innerWidth - 30, 1030],
        ["pointerup", innerWidth - 30, 1031],
      ] as const) {
        const event = new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 74,
          pointerType: "touch",
          isPrimary: true,
          button: type === "pointerdown" ? 0 : -1,
          clientX: x,
          clientY: y,
        });
        Object.defineProperty(event, "timeStamp", { value: time });
        (type === "pointerdown" ? card : document).dispatchEvent(event);
      }
    });
    const layer = page.locator('[data-drag-layer-for="debug_cleopatra"]');
    await expect(layer).toHaveCount(1);
    for (let frame = 0; frame < 45; frame += 1) {
      await page.clock.runFor(16);
      expect(
        await page
          .locator("[data-drag-layer-for]")
          .evaluateAll((layers) =>
            layers.every(
              (element) =>
                Number((element as HTMLElement).style.getPropertyValue("--drag-rotation")) === 0,
            ),
          ),
      ).toBe(true);
    }
    await page.clock.runFor(2500);
    await expect(layer).toHaveCount(0);
    expect(
      await page
        .locator("[data-card-id]")
        .evaluateAll((cards) =>
          cards.every(
            (card) =>
              Number.parseFloat((card as HTMLElement).style.getPropertyValue("--card-rotation")) ===
              0,
          ),
        ),
    ).toBe(true);
    await page.getByLabel("Вращение портретов").check();
    await page.getByRole("button", { name: "Заново", exact: true }).click();
    expect(
      await page
        .locator("[data-card-id]")
        .evaluateAll((cards) =>
          cards.some(
            (card) =>
              Number.parseFloat((card as HTMLElement).style.getPropertyValue("--card-rotation")) !==
              0,
          ),
        ),
    ).toBe(true);
    await page.getByLabel("Вращение портретов").uncheck();
    await page.reload();
    await expect(page.getByLabel("Вращение портретов")).not.toBeChecked();
  });
}

for (const straighten of [false, true]) {
  test(`inverted portraits ${straighten ? "straighten" : "keep their landing angle"} when released`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/debug.html#debug_rulers_regions");
    await page.getByLabel("Вращение портретов").check();
    await page.getByLabel("Выпрямлять после броска").setChecked(straighten);
    const card = page.locator('[data-card-id="debug_peter"]');
    await expect(card).toHaveAttribute("data-image-ready", "cutout");
    const position = await card.evaluate((element) => {
      (element as HTMLElement).style.setProperty("--card-rotation", "180deg");
      (element as HTMLElement).style.setProperty("--card-z", "100");
      const r = element.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(position.x, position.y);
    await page.mouse.down();
    await page.mouse.move(position.x + 25, position.y, { steps: 3 });
    await page.mouse.up();
    await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
    const angle = await card.evaluate((element) =>
      Math.abs(parseFloat((element as HTMLElement).style.getPropertyValue("--card-rotation"))),
    );
    if (straighten) expect(angle).toBeLessThanOrEqual(8);
    else expect(angle).toBeGreaterThan(170);
    await page.getByRole("button", { name: "← Уровни" }).click();
    await page.getByTestId("debug_rulers_regions").click();
    const restored = await card.evaluate((element) =>
      Math.abs(parseFloat((element as HTMLElement).style.getPropertyValue("--card-rotation"))),
    );
    expect(restored).toBeCloseTo(angle);
    await page.reload();
    await expect(page.getByLabel("Вращение портретов")).toBeChecked();
    await expect(page.getByLabel("Выпрямлять после броска")).toBeChecked({ checked: straighten });
  });
}

import { expect, test } from "@playwright/test";
import { TOKEN_LEVELS } from "../src/app/debug-levels/token-catalog.js";

for (const level of TOKEN_LEVELS) {
  test(`${level.id} loads every small chip and completes with ${level.categories.length} destinations`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/debug.html#${level.id}`);
    await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(
      level.cards.length,
    );
    await expect(page.locator(".table-container--zone")).toHaveCount(level.categories.length);
    const zones = await page.locator(".table-container--zone").evaluateAll((elements) =>
      elements.map((element) => {
        const r = element.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width };
      }),
    );
    expect(new Set(zones.map(({ y }) => Math.round(y))).size).toBe(1);
    expect(
      zones.every(
        (r, index) =>
          index === 0 || r.x >= (zones[index - 1]?.x ?? 0) + (zones[index - 1]?.width ?? 0),
      ),
    ).toBe(true);
    for (const card of level.cards) {
      await page.locator(`[data-card-id="${card.id}"]`).focus();
      await page.keyboard.press("Enter");
      await page.locator(`[data-destination-id="${card.correctCategoryId}"]`).click();
    }
    await page.getByTestId("check-session").click();
    await expect(page.getByTestId("gameplay-result")).toBeVisible();
    await expect(page.getByTestId("gameplay-status")).toHaveText("Отлично, всё верно!");
    await page.getByTestId("replay-session").click();
    await expect(page.locator(".table-container--tray [data-card-id]")).toHaveCount(
      level.cards.length,
    );
  });
}

for (const width of [320, 393]) {
  test(`42 chips form overlapping compact piles at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 852 });
    await page.goto("/debug.html#debug_tokens_three_colors");
    const cards = page.locator("[data-card-id]");
    await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(42);
    const hits = await cards.evaluateAll((elements) =>
      elements.map((element) => {
        const r = element.getBoundingClientRect();
        const image = element.querySelector("img");
        return {
          width: (element as HTMLElement).offsetWidth,
          source: image?.getAttribute("src"),
          reachable:
            document
              .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
              ?.closest("[data-card-id]") === element,
        };
      }),
    );
    expect(hits.every(({ width }) => width >= 54 && width <= 60)).toBe(true);
    expect(hits.filter(({ reachable }) => reachable).length).toBeGreaterThan(0);
    expect(hits.filter(({ reachable }) => reachable).length).toBeLessThan(42);
    expect(hits.every(({ source }) => source?.startsWith("data:image/svg+xml"))).toBe(true);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    await page.screenshot({ path: `test-results/tokens-${width}.png` });
  });
}

test("a small chip moves through native touch and returns to its own topic", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 },
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/debug.html#debug_tokens_colors");
    await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(36);
    const pick = await page
      .locator(".table-container--tray [data-card-id]")
      .evaluateAll((cards) => {
        const visible = cards.flatMap((card) => {
          const r = card.getBoundingClientRect();
          return document
            .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            ?.closest("[data-card-id]") === card
            ? [
                {
                  id: (card as HTMLElement).dataset.cardId ?? "",
                  x: r.x + r.width / 2,
                  y: r.y + r.height / 2,
                },
              ]
            : [];
        });
        return visible.at(-1);
      });
    if (!pick) throw new Error("Missing exposed chip");
    const target = pick.id.startsWith("debug_red_") ? "debug_tokens_red" : "debug_tokens_blue";
    const end = await page.locator(`[data-cards-for="${target}"]`).boundingBox();
    if (!end) throw new Error("Missing touch target");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: pick.x, y: pick.y, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: end.x + end.width / 2, y: end.y + end.height / 2, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(
      page.locator(`[data-cards-for="${target}"] [data-card-id="${pick.id}"]`),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "← Уровни" }).click();
    await expect(page).toHaveURL(/#tokens$/);
    await expect(page.locator(".debug-level")).toHaveCount(3);
    await page.getByRole("button", { name: "← Все темы" }).click();
    await expect(page.locator('[data-testid^="debug-topic-"]')).toHaveCount(3);
  } finally {
    await context.close();
  }
});

test("resizing preserves the piles and placed chips", async ({ page }) => {
  await page.goto("/debug.html#debug_letters_alphabet");
  await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(33);
  await page.locator('[data-card-id="debug_letter_yo"]').focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-destination-id="debug_letters_vowels"]').click();
  const positions = () =>
    page.locator(".table-container--tray [data-card-id]").evaluateAll((cards) =>
      cards.map((card) => ({
        id: (card as HTMLElement).dataset.cardId,
        x: (card as HTMLElement).dataset.logicalX,
        y: (card as HTMLElement).dataset.logicalY,
      })),
    );
  const before = await positions();
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(33);
  await expect(
    page.locator('[data-cards-for="debug_letters_vowels"] [data-card-id="debug_letter_yo"]'),
  ).toHaveCount(1);
  expect(await positions()).toEqual(before);
  await page.screenshot({ path: "test-results/letters-mobile.png" });
});

test("a piled deal can be unpacked to its last chip by taking only exposed pieces", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/debug.html#debug_tokens_three_colors");
  await expect(page.locator('[data-image-ready="cutout"][data-card-id]')).toHaveCount(42);
  for (let left = 42; left > 0; left -= 1) {
    const pick = await page
      .locator(".table-container--tray [data-card-id]")
      .evaluateAll((cards) => {
        const visible = cards.flatMap((card) => {
          const r = card.getBoundingClientRect();
          const x = r.x + r.width / 2;
          const y = r.y + r.height / 2;
          return document.elementFromPoint(x, y)?.closest("[data-card-id]") === card
            ? [{ id: (card as HTMLElement).dataset.cardId ?? "", x, y }]
            : [];
        });
        return visible.at(-1);
      });
    if (!pick) throw new Error(`No exposed chip with ${left} pieces remaining`);
    const color = pick.id.split("_")[1];
    const target = await page.locator(`[data-cards-for="debug_tokens_${color}"]`).boundingBox();
    if (!target) throw new Error("Missing destination");
    await page.mouse.move(pick.x, pick.y);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 2 });
    await page.mouse.up();
    await expect(page.locator(".table-container--tray [data-card-id]")).toHaveCount(left - 1);
  }
  await page.getByTestId("check-session").click();
  await expect(page.getByTestId("gameplay-result")).toBeVisible();
});

import { expect, test } from "@playwright/test";

async function openFirstLevel(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
}

async function placeEveryCardCorrectly(page) {
  await page.evaluate(async () => {
    const [{ appState, render }, { moveCard }] = await Promise.all([
      import("/js/app.js"),
      import("/js/game.js"),
    ]);
    const level = appState.levels.find((candidate) => candidate.id === appState.currentLevel.levelId);
    for (const card of level.cards) {
      moveCard(appState.currentLevel, level, card.id, card.correctCategoryId);
    }
    render();
  });
}

async function touchDrag(client, page, source, target, { steps = 4, stepDelay = 12 } = {}) {
  await source.scrollIntoViewIfNeeded();
  await source.evaluate((element) => { element.style.zIndex = "999"; });
  const sourceBox = await source.boundingBox();
  const targetBox = typeof target === "object" && "x" in target ? target : await target.boundingBox();
  const start = { x: sourceBox.x + sourceBox.width / 2, y: sourceBox.y + sourceBox.height / 2 };
  const end = "width" in targetBox
    ? { x: targetBox.x + targetBox.width / 2, y: targetBox.y + Math.min(targetBox.height / 2, 54) }
    : targetBox;
  const point = (x, y) => [{ x, y, id: 0, radiusX: 8, radiusY: 8, force: 1 }];

  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(start.x, start.y) });
  for (let index = 1; index <= steps; index += 1) {
    const progress = index / steps;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(start.x + (end.x - start.x) * progress, start.y + (end.y - start.y) * progress),
    });
    if (stepDelay) await page.waitForTimeout(stepDelay);
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator(".drag-clone")).toHaveCount(0);
}

test.describe("Stage 9 mobile acceptance", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 375, height: 667 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
  ]) {
    test(`${viewport.width}px portrait remains usable across dynamic viewport heights`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openFirstLevel(page);
      await placeEveryCardCorrectly(page);

      for (const height of [viewport.height, Math.max(568, viewport.height - 180), viewport.height]) {
        await page.setViewportSize({ width: viewport.width, height });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const button = page.getByRole("button", { name: "Check", exact: true });
        await button.scrollIntoViewIfNeeded();
        const box = await button.boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
      }
    });
  }

  test("all eight levels complete through touch drags, unlock, persist, and survive reload", async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 2000 });
    await page.goto("/");
    await page.getByRole("button", { name: "Start sorting" }).click();
    const client = await page.context().newCDPSession(page);

    for (let order = 1; order <= 8; order += 1) {
      if (order === 1) await page.locator("[data-level-id='edible_or_not']").click();
      const cards = await page.evaluate(async () => {
        const { appState } = await import("/js/app.js");
        const level = appState.levels.find((candidate) => candidate.id === appState.currentLevel.levelId);
        return level.cards.map(({ id, correctCategoryId }) => ({ id, correctCategoryId }));
      });
      for (const card of cards) {
        const source = page.locator(`[data-card-id='${card.id}']`);
        const target = page.locator(`[data-container-id='${card.correctCategoryId}']`);
        await touchDrag(client, page, source, target, { steps: order % 2 ? 3 : 7, stepDelay: order % 2 ? 0 : 8 });
        await expect(target.locator(`[data-card-id='${card.id}']`)).toHaveCount(1);
      }
      await page.getByRole("button", { name: "Check", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Perfect" })).toBeVisible();
      if (order < 8) await page.getByRole("button", { name: "Next level" }).click();
    }

    await expect(page.getByText("You completed the first playtest set.")).toBeVisible();
    await page.getByRole("button", { name: "Finish playtest" }).click();
    await expect(page.getByLabel("8 of 8 levels complete")).toBeVisible();
    await page.locator("[data-level-id='edible_or_not']").click();
    const replayCards = await page.evaluate(async () => {
      const { appState } = await import("/js/app.js");
      const level = appState.levels.find((candidate) => candidate.id === appState.currentLevel.levelId);
      return level.cards.map(({ id, correctCategoryId }) => ({ id, correctCategoryId }));
    });
    for (const card of replayCards) {
      const target = page.locator(`[data-container-id='${card.correctCategoryId}']`);
      await touchDrag(client, page, page.locator(`[data-card-id='${card.id}']`), target, { steps: 4, stepDelay: 4 });
      await expect(target.locator(`[data-card-id='${card.id}']`)).toHaveCount(1);
    }
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Perfect" })).toBeVisible();
    await page.getByRole("button", { name: "Level list" }).click();
    await expect(page.getByLabel("8 of 8 levels complete")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Start sorting" }).click();
    await expect(page.getByLabel("8 of 8 levels complete")).toBeVisible();
    await expect(page.locator(".level-tile[data-status='perfect']")).toHaveCount(8);
  });

  test("touch gesture matrix covers tray, zones, misses, and fast/slow routes", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 1100 });
    await openFirstLevel(page);
    const client = await page.context().newCDPSession(page);
    const cards = page.locator(".card-tray .game-card");
    const firstId = await cards.nth(0).getAttribute("data-card-id");
    const secondId = await cards.nth(1).getAttribute("data-card-id");
    const zones = page.locator(".game-zone");
    const firstZone = zones.nth(0);
    const secondZone = zones.nth(1);
    const tray = page.locator(".card-tray");

    await touchDrag(client, page, page.locator(`[data-card-id='${firstId}']`), firstZone, { steps: 2, stepDelay: 0 });
    await expect(firstZone.locator(`[data-card-id='${firstId}']`)).toHaveCount(1);
    await touchDrag(client, page, page.locator(`[data-card-id='${firstId}']`), secondZone, { steps: 10, stepDelay: 18 });
    await expect(secondZone.locator(`[data-card-id='${firstId}']`)).toHaveCount(1);
    await touchDrag(client, page, page.locator(`[data-card-id='${firstId}']`), tray, { steps: 4, stepDelay: 8 });
    await expect(tray.locator(`[data-card-id='${firstId}']`)).toHaveCount(1);

    const originalContainer = await page.locator(`[data-card-id='${secondId}']`).evaluate((element) => element.closest("[data-container-id]").dataset.containerId);
    await touchDrag(client, page, page.locator(`[data-card-id='${secondId}']`), { x: 8, y: 20 }, { steps: 5, stepDelay: 5 });
    await expect(page.locator(`[data-container-id='${originalContainer}'] [data-card-id='${secondId}']`)).toHaveCount(1);

    const trackingCard = page.locator(`[data-card-id='${firstId}']`);
    const trackingBox = await trackingCard.boundingBox();
    const offsetX = trackingBox.width / 2;
    const offsetY = trackingBox.height / 2;
    const startX = trackingBox.x + offsetX;
    const startY = trackingBox.y + offsetY;
    const moveX = 260;
    const moveY = 260;
    const point = (x, y) => [{ x, y, id: 7, radiusX: 8, radiusY: 8, force: 1 }];
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(startX, startY) });
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(moveX, moveY) });
    await expect(page.locator(".drag-clone")).toHaveCount(1);
    await expect.poll(async () => page.locator(".drag-clone").evaluate((element) => element.style.transform)).toContain("translate3d");
    const tracking = await page.locator(".drag-clone").evaluate((element) => {
      const match = element.style.transform.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px/);
      return { left: Number(match?.[1]), top: Number(match?.[2]), transition: getComputedStyle(element).transitionDuration };
    });
    expect(tracking.left).toBeCloseTo(moveX - offsetX, 0);
    expect(tracking.top).toBeCloseTo(moveY - offsetY, 0);
    const trackingTransitionSeconds = tracking.transition.endsWith("ms")
      ? Number.parseFloat(tracking.transition) / 1000
      : Number.parseFloat(tracking.transition);
    expect(trackingTransitionSeconds).toBeLessThanOrEqual(0.00001);
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator(".drag-clone")).toHaveCount(0);
  });

  test("touch orientation change and viewport rotation leave no active drag artifacts", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openFirstLevel(page);
    const client = await page.context().newCDPSession(page);
    const card = page.locator(".card-tray .game-card").first();
    await card.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const box = await card.boundingBox();
    const point = (x, y) => [{ x, y, id: 3, radiusX: 8, radiusY: 8, force: 1 }];
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(box.x + box.width / 2, box.y + box.height / 2) });
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(box.x + box.width / 2 + 30, box.y + box.height / 2 - 30) });
    await expect(page.locator(".drag-clone")).toHaveCount(1);

    await page.evaluate(() => window.dispatchEvent(new Event("orientationchange")));
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator(".drag-clone")).toHaveCount(0);
    await expect(page.locator(".is-drag-placeholder")).toHaveCount(0);
    await expect.poll(() => page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.activeDrag)).toBeNull();
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  });

  test("touchCancel and a background visibility signal both clear transient drag state", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openFirstLevel(page);
    const beginTouchDrag = async (client, id) => {
      const card = page.locator(".card-tray .game-card").first();
      await card.evaluate((element) => element.scrollIntoView({ block: "center" }));
      const box = await card.boundingBox();
      const point = (x, y) => [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }];
      await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(box.x + 12, box.y + 12) });
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(box.x + 42, box.y - 18) });
      await expect(page.locator(".drag-clone")).toHaveCount(1);
    };

    const cancelClient = await page.context().newCDPSession(page);
    await beginTouchDrag(cancelClient, 4);
    await cancelClient.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(page.locator(".drag-clone")).toHaveCount(0);
    await expect(page.locator(".is-drag-placeholder")).toHaveCount(0);

    await page.reload();
    await page.getByRole("button", { name: "Start sorting" }).click();
    await page.locator("[data-level-id='edible_or_not']").click();
    const backgroundClient = await page.context().newCDPSession(page);
    await beginTouchDrag(backgroundClient, 5);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator(".drag-clone")).toHaveCount(0);
    await expect.poll(() => page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.activeDrag)).toBeNull();
  });

  test("a 16-card level auto-scrolls in both directions without a stuck touch drag", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 568 });
    await page.addInitScript(() => {
      const date = new Date().toISOString();
      const ids = ["edible_or_not", "animals_by_class", "countries_by_continent", "world_war_ii_sides", "cities_by_country", "mythological_figures", "rulers_by_fate", "living_status"];
      const completedLevels = Object.fromEntries(ids.slice(0, 1).map((id) => [id, {
        status: "perfect", bestChecks: 1, completedAt: date, lastPlayedAt: date,
      }]));
      localStorage.setItem("sortwise.progress.v1", JSON.stringify({ version: 1, completedLevels }));
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Start sorting" }).click();
    await page.locator("[data-level-id='animals_by_class']").click();
    const client = await page.context().newCDPSession(page);

    const trayCard = page.locator(".card-tray .game-card").first();
    await touchDrag(client, page, trayCard, page.locator("[data-container-id='mammals']"));
    await page.evaluate(() => scrollTo(0, 0));
    const placedCard = page.locator(".game-zone .game-card").first();
    const placedBox = await placedCard.boundingBox();
    const start = { x: placedBox.x + placedBox.width / 2, y: placedBox.y + placedBox.height / 2 };
    const point = (x, y, id = 0) => [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }];
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(start.x, start.y) });
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(start.x + 20, 560) });
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 2500 }).toBeGreaterThan(0);
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator(".drag-clone")).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: "Start sorting" }).click();
    await page.locator("[data-level-id='animals_by_class']").click();
    const upwardClient = await page.context().newCDPSession(page);

    const card = page.locator(".card-tray .game-card").first();
    await card.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    expect(before).toBeGreaterThan(0);
    const box = await card.boundingBox();
    await upwardClient.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(box.x + box.width / 2, box.y + box.height / 2, 1) });
    await upwardClient.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(box.x + box.width / 2 + 12, box.y + box.height / 2 - 12, 1) });
    await expect(page.locator(".drag-clone")).toHaveCount(1);
    await upwardClient.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(box.x + box.width / 2 + 20, 8, 1) });
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 2500 }).toBeLessThan(before);
    await upwardClient.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator(".drag-clone")).toHaveCount(0);
  });

  test("keyboard focus, text status, and reduced motion remain available", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await openFirstLevel(page);
    let card;
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press("Tab");
      card = page.locator(":focus");
      if (await card.evaluate((element) => element.classList.contains("game-card"))) break;
    }
    await expect(card).toBeFocused();
    const focusState = await card.evaluate((element) => ({
      visible: element.matches(":focus-visible"),
      outline: getComputedStyle(element).outlineStyle,
    }));
    expect(focusState).toEqual({ visible: true, outline: "solid" });
    await card.press("Enter");
    await expect(page.locator("#check-hint")).toContainText(/Place all cards|All cards placed/);
    const animationDuration = await page.locator(".screen-view").evaluate((element) => getComputedStyle(element).animationDuration);
    const durationInSeconds = animationDuration.endsWith("ms")
      ? Number.parseFloat(animationDuration) / 1000
      : Number.parseFloat(animationDuration);
    expect(durationInSeconds).toBeLessThanOrEqual(0.00001);
  });
});

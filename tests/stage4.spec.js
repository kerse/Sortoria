import { expect, test } from "@playwright/test";
import { LEVELS } from "../js/levels.js";
import { canCheck, countPlacedCards, createGameState, getCardsInContainer, moveCard, TRAY_ID } from "../js/game.js";

const tutorial = LEVELS[0];

test("game state uses placements as the ordered source of truth", () => {
  const state = createGameState(tutorial, () => 0);
  const cardIds = tutorial.cards.map((item) => item.id);

  expect(state.levelId).toBe(tutorial.id);
  expect(state.phase).toBe("playing");
  expect(state.checks).toBe(0);
  expect(state.activeDrag).toBeNull();
  expect(Object.keys(state.placements).sort()).toEqual([...cardIds].sort());
  expect(getCardsInContainer(state, TRAY_ID)).toHaveLength(tutorial.cards.length);
  expect(Object.values(state.placements).every((placement) => (
    Object.keys(placement).sort().join(",") === "containerId,index,position,z"
    && Number.isFinite(placement.position.x)
    && Number.isFinite(placement.position.y)
    && Number.isFinite(placement.position.rotation)
  ))).toBe(true);
  expect(Object.values(state.cardStatus).every((status) => status === "idle")).toBe(true);
  expect(canCheck(state)).toBe(false);
});

test("moveCard preserves existing card order while moving independently positioned cards", () => {
  const state = createGameState(tutorial, () => 0);
  const [first, second] = getCardsInContainer(state, TRAY_ID);
  const trayBefore = structuredClone(state.placements);

  expect(moveCard(state, tutorial, first, "food")).toBe(true);
  expect(moveCard(state, tutorial, second, "food")).toBe(true);
  expect(getCardsInContainer(state, "food")).toEqual([first, second]);
  expect(getCardsInContainer(state, TRAY_ID).every((id) => state.placements[id].index === trayBefore[id].index)).toBe(true);

  moveCard(state, tutorial, first, "not_food");
  expect(getCardsInContainer(state, "food")).toEqual([second]);
  expect(getCardsInContainer(state, "not_food")).toEqual([first]);
  moveCard(state, tutorial, first, TRAY_ID);
  expect(getCardsInContainer(state, TRAY_ID).at(-1)).toBe(first);
});

test("moving an error clears stale feedback and completed state blocks moves", () => {
  const state = createGameState(tutorial, () => 0);
  const cardId = getCardsInContainer(state, TRAY_ID)[0];
  state.phase = "checked_with_errors";
  state.cardStatus[cardId] = "error";
  state.lastCheck = { errorCardIds: [cardId], correctCardIds: [] };

  moveCard(state, tutorial, cardId, "food");
  expect(state.phase).toBe("playing");
  expect(state.cardStatus[cardId]).toBe("idle");
  expect(state.lastCheck).toEqual({ errorCardIds: [], correctCardIds: [] });

  state.phase = "completed";
  const before = structuredClone(state.placements[cardId]);
  expect(moveCard(state, tutorial, cardId, TRAY_ID)).toBe(false);
  expect(state.placements[cardId]).toEqual(before);
});

test.describe("game screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Start sorting" }).click();
    await page.locator("[data-level-id='edible_or_not']").click();
  });

  test("renders title, placement progress, zones, tray, and disabled Check", async ({ page }) => {
    await expect(page.getByRole("heading", { name: tutorial.title })).toBeVisible();
    await expect(page.locator(".brand")).toHaveText("Sortwise");
    await expect(page.getByRole("button", { name: "Go back" })).toBeVisible();
    await expect(page.locator("#topbar-progress")).toHaveText("0 / 8");
    await expect(page.locator(".game-zone")).toHaveCount(2);
    await expect(page.locator(".game-card")).toHaveCount(8);
    await expect(page.getByRole("button", { name: "Check" })).toBeDisabled();
    await expect(page.locator("#check-hint")).toHaveText("Place all cards");
  });

  test("rerender preserves shuffled order and an ordinary click does not move a card", async ({ page }) => {
    const initialOrder = await page.locator("[data-container-id='tray'] .game-card").evaluateAll((elements) => elements.map((element) => element.dataset.cardId));
    await page.evaluate(async () => (await import("/js/app.js")).render());
    expect(await page.locator("[data-container-id='tray'] .game-card").evaluateAll((elements) => elements.map((element) => element.dataset.cardId))).toEqual(initialOrder);

    const firstCard = page.locator(`[data-card-id='${initialOrder[0]}']`);
    const placementBefore = await page.evaluate(async (cardId) => structuredClone((await import("/js/app.js")).appState.currentLevel.placements[cardId]), initialOrder[0]);
    await firstCard.evaluate((element) => { element.style.zIndex = "999"; });
    await firstCard.click();
    await expect(page.locator("#topbar-progress")).toHaveText("0 / 8");
    await expect(page.locator("[data-container-id='food'] .game-card")).toHaveCount(0);
    expect(await page.evaluate(async (cardId) => (await import("/js/app.js")).appState.currentLevel.placements[cardId], initialOrder[0])).toEqual(placementBefore);
    await page.evaluate(async () => (await import("/js/app.js")).render());
    await expect(page.locator(`[data-container-id='tray'] [data-card-id='${initialOrder[0]}']`)).toBeVisible();
  });

  test("Check enables only after every card leaves the tray", async ({ page }) => {
    await page.evaluate(async () => {
      const app = await import("/js/app.js");
      const game = await import("/js/game.js");
      const level = app.appState.levels.find((item) => item.id === app.appState.currentLevel.levelId);
      for (const cardId of game.getCardsInContainer(app.appState.currentLevel, game.TRAY_ID)) {
        game.moveCard(app.appState.currentLevel, level, cardId, level.categories[0].id);
      }
      app.render();
    });

    await expect(page.getByRole("button", { name: "Check" })).toBeEnabled();
    await expect(page.locator("#check-hint")).toHaveText("All cards placed");
    await expect(page.locator("#topbar-progress")).toHaveText("8 / 8");
  });

  test("game table has no horizontal overflow at mobile widths", async ({ page }) => {
    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const dimensions = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
      expect(dimensions.scroll).toBe(dimensions.client);
      expect(await page.locator(".game-zone").evaluateAll((zones) => zones.every((zone) => zone.getBoundingClientRect().height >= 128))).toBe(true);
    }
    expect(await page.locator(".card-tray__cards").evaluate((tray) => new Set([...tray.children].map((card) => Math.round(card.getBoundingClientRect().top))).size)).toBeGreaterThan(1);
    const checkStyle = await page.locator(".check-bar").evaluate((element) => ({
      position: getComputedStyle(element).position,
      bottom: getComputedStyle(element).bottom,
      paddingBottom: Number.parseFloat(getComputedStyle(element).paddingBottom),
    }));
    expect(checkStyle.position).toBe("sticky");
    expect(checkStyle.bottom).toBe("0px");
    expect(checkStyle.paddingBottom).toBeGreaterThanOrEqual(12);
  });

  test("first level fits a short desktop viewport without vertical scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const dimensions = await page.evaluate(() => ({
      client: document.documentElement.clientHeight,
      scroll: document.documentElement.scrollHeight,
    }));
    expect(dimensions.scroll).toBe(dimensions.client);
  });

  test("four-zone levels use a two-column grid and collapse on narrow screens", async ({ page }) => {
    await page.getByRole("button", { name: "Go back" }).click();
    await page.evaluate(async () => {
      const { appState, render } = await import("/js/app.js");
      appState.progress = { edible_or_not: { bestResult: "solved" } };
      render();
    });
    await page.locator("[data-level-id='animals_by_class']").click();
    await expect(page.locator(".game-zone")).toHaveCount(4);

    await page.setViewportSize({ width: 390, height: 800 });
    expect(await page.locator(".game-zone").evaluateAll((zones) => new Set(zones.map((zone) => Math.round(zone.getBoundingClientRect().left))).size)).toBe(2);
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.locator(".game-zone").evaluateAll((zones) => new Set(zones.map((zone) => Math.round(zone.getBoundingClientRect().left))).size)).toBe(1);
  });

  test("completed state replaces the table with a result and blocks interaction", async ({ page }) => {
    await page.evaluate(async () => {
      const { appState, render } = await import("/js/app.js");
      appState.currentLevel.phase = "completed";
      appState.currentLevel.result = "solved";
      render();
    });

    await expect(page.getByRole("heading", { name: "Solved" })).toBeVisible();
    await expect(page.getByText(tutorial.completionText)).toBeVisible();
    await expect(page.locator(".game-zone")).toHaveCount(0);
    await expect(page.locator(".game-card")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Check" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Level list" })).toBeVisible();
  });
});

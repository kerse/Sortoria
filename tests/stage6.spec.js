import { expect, test } from "@playwright/test";
import { LEVELS } from "../js/levels.js";
import { checkAnswers, createGameState, moveCard } from "../js/game.js";

function placeAllCorrectly(state, level) {
  for (const item of level.cards) moveCard(state, level, item.id, item.correctCategoryId);
}

test("check is rejected while cards remain in the tray", () => {
  const level = LEVELS[0];
  const state = createGameState(level, () => 0);
  expect(checkAnswers(state, level)).toEqual({ status: "incomplete", errorCardIds: [], correctCardIds: [] });
  expect(state.checks).toBe(0);
  expect(state.phase).toBe("playing");
});

test("one correct check produces Perfect and marks every card correct", () => {
  const level = LEVELS[0];
  const state = createGameState(level, () => 0);
  placeAllCorrectly(state, level);
  const result = checkAnswers(state, level);

  expect(result.status).toBe("perfect");
  expect(result.errorCardIds).toEqual([]);
  expect(result.correctCardIds).toHaveLength(level.cards.length);
  expect(state.checks).toBe(1);
  expect(state.phase).toBe("completed");
  expect(state.result).toBe("perfect");
  expect(Object.values(state.cardStatus).every((status) => status === "correct")).toBe(true);
});

test("errors stay in place, remain visible individually, and corrected recheck produces Solved", () => {
  const level = LEVELS[0];
  const state = createGameState(level, () => 0);
  placeAllCorrectly(state, level);
  moveCard(state, level, "apple", "not_food");
  moveCard(state, level, "stone", "food");
  const wrongPlacements = structuredClone(state.placements);

  const first = checkAnswers(state, level);
  expect(first.status).toBe("incomplete");
  expect(first.errorCardIds.sort()).toEqual(["apple", "stone"]);
  expect(state.phase).toBe("checked_with_errors");
  expect(state.placements).toEqual(wrongPlacements);
  expect(state.cardStatus.apple).toBe("error");
  expect(state.cardStatus.stone).toBe("error");
  expect(state.cardStatus.bread).toBe("correct");

  moveCard(state, level, "apple", "food");
  expect(state.cardStatus.apple).toBe("idle");
  expect(state.cardStatus.stone).toBe("error");
  expect(state.lastCheck.errorCardIds).toEqual(["stone"]);
  expect(state.phase).toBe("checked_with_errors");
  moveCard(state, level, "stone", "not_food");
  expect(state.phase).toBe("playing");

  const second = checkAnswers(state, level);
  expect(second.status).toBe("solved");
  expect(state.checks).toBe(2);
  expect(state.result).toBe("solved");
});

test.describe("check and result UI", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Start sorting" }).click();
    await page.locator("[data-level-id='edible_or_not']").click();
  });

  test("perfect result shows facts and advances to a fresh next level", async ({ page }) => {
    await page.evaluate(async () => {
      const app = await import("/js/app.js");
      const game = await import("/js/game.js");
      const level = app.appState.levels[0];
      for (const item of level.cards) game.moveCard(app.appState.currentLevel, level, item.id, item.correctCategoryId);
      app.render();
    });
    await page.getByRole("button", { name: "Check" }).click();

    await expect(page.getByRole("heading", { name: "Perfect" })).toBeVisible();
    await expect(page.getByText(LEVELS[0].completionText)).toBeVisible();
    await expect(page.locator(".fact-list li")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Next level" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Level list" })).toBeVisible();
    expect(await page.evaluate(async () => (await import("/js/app.js")).appState.progress.edible_or_not.bestResult)).toBe("perfect");

    await page.getByRole("button", { name: "Next level" }).click();
    await expect(page.getByRole("heading", { name: "Animals by Class" })).toBeVisible();
    await expect(page.locator("[data-container-id='tray'] .game-card")).toHaveCount(16);
    expect(await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.checks)).toBe(0);
  });

  test("partial result gives neutral feedback and preserves other error markers while fixing", async ({ page }) => {
    const wrong = await page.evaluate(async () => {
      const app = await import("/js/app.js");
      const game = await import("/js/game.js");
      const level = app.appState.levels[0];
      for (const item of level.cards) game.moveCard(app.appState.currentLevel, level, item.id, item.correctCategoryId);
      game.moveCard(app.appState.currentLevel, level, "apple", "not_food");
      game.moveCard(app.appState.currentLevel, level, "stone", "food");
      app.render();
      return structuredClone(app.appState.currentLevel.placements);
    });
    await page.getByRole("button", { name: "Check" }).click();

    await expect(page.getByRole("status")).toHaveText("Almost — 2 cards need another place");
    await expect(page.locator(".game-card--error")).toHaveCount(2);
    await expect(page.locator(".game-card--correct")).toHaveCount(6);
    expect(await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.placements)).toEqual(wrong);

    await page.evaluate(async () => {
      const app = await import("/js/app.js");
      const game = await import("/js/game.js");
      const level = app.appState.levels[0];
      game.moveCard(app.appState.currentLevel, level, "apple", "food");
      app.render();
    });
    await expect(page.locator("[data-card-id='apple']")).not.toHaveClass(/game-card--error/);
    await expect(page.locator("[data-card-id='stone']")).toHaveClass(/game-card--error/);
    await expect(page.getByRole("status")).toHaveText("Almost — 1 card needs another place");

    await page.evaluate(async () => {
      const app = await import("/js/app.js");
      const game = await import("/js/game.js");
      game.moveCard(app.appState.currentLevel, app.appState.levels[0], "stone", "not_food");
      app.render();
    });
    await page.getByRole("button", { name: "Check again" }).click();
    await expect(page.getByRole("heading", { name: "Solved" })).toBeVisible();
  });

  test("last level replaces Next with playtest completion", async ({ page }) => {
    await page.getByRole("button", { name: "Go back" }).click();
    await page.evaluate(async () => {
      const { appState, render } = await import("/js/app.js");
      appState.progress = Object.fromEntries(appState.levels.slice(0, 7).map((level) => [level.id, { bestResult: "solved" }]));
      render();
    });
    await page.locator("[data-level-id='living_status']").click();
    await page.evaluate(async () => {
      const app = await import("/js/app.js");
      const game = await import("/js/game.js");
      const level = app.appState.levels[7];
      for (const item of level.cards) game.moveCard(app.appState.currentLevel, level, item.id, item.correctCategoryId);
      app.render();
    });
    await page.getByRole("button", { name: "Check" }).click();

    await expect(page.getByText("You completed the first playtest set.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Next level" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Finish playtest" })).toBeVisible();
  });
});

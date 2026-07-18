import { expect, test } from "@playwright/test";

async function showLevel(page, levelId) {
  await page.evaluate(async (id) => {
    const app = await import("/js/app.js");
    const game = await import("/js/game.js");
    const level = app.appState.levels.find((item) => item.id === id);
    app.appState.currentLevel = game.createGameState(level, () => 0.5);
    app.appState.screen = "game";
    app.render();
  }, levelId);
}

test("country cards render drawn flags while keeping country names", async ({ page }) => {
  await page.goto("/");
  await showLevel(page, "countries_by_continent");

  await expect(page.locator(".game-card[data-card-shape='flag']")).toHaveCount(16);
  await expect(page.locator(".game-card__flag svg")).toHaveCount(16);
  await expect(page.locator("[data-card-id='japan'] .game-card__flag circle")).toHaveCount(1);
  await expect(page.locator("[data-card-id='france'] .game-card__title")).toHaveText("France");
});

test("ruler cards render local portrait sprites while keeping names", async ({ page }) => {
  await page.goto("/");
  await showLevel(page, "rulers_by_fate");

  await expect(page.locator(".game-card[data-card-shape='portrait']")).toHaveCount(16);
  await expect(page.locator(".game-card__portrait")).toHaveCount(16);
  await expect(page.locator("[data-card-id='abraham_lincoln'] .game-card__title")).toHaveText("Abraham Lincoln");
  await expect(page.locator("[data-card-id='abraham_lincoln'] .game-card__portrait")).toHaveCSS("background-image", /rulers-portrait-atlas\.png/);
});

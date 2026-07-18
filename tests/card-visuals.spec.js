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
  await expect(page.locator(".game-card__flag img")).toHaveCount(16);
  await expect(page.locator("[data-card-id='japan'] .game-card__flag img")).toHaveAttribute("src", /jp\.svg$/);
  await expect(page.locator("[data-card-id='france'] .game-card__title")).toHaveText("France");
  await page.waitForFunction(() => [...document.querySelectorAll(".game-card__flag img")].every((image) => image.complete && image.naturalWidth > 0));
  await page.setViewportSize({ width: 360, height: 800 });
  const layout = await page.locator(".card-tray .game-card").evaluateAll((cards) => {
    const boxes = cards.map((card) => card.getBoundingClientRect());
    return boxes.every((box, index) => boxes.slice(index + 1).every((other) => (
      box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top
    )));
  });
  expect(layout).toBe(true);
});

test("ruler cards render local portrait sprites while keeping names", async ({ page }) => {
  await page.goto("/");
  const atlasResponse = page.waitForResponse((response) => response.url().endsWith("/assets/cards/rulers-portrait-atlas.webp"));
  await showLevel(page, "rulers_by_fate");

  expect((await atlasResponse).ok()).toBe(true);
  await expect(page.locator(".game-card[data-card-shape='portrait']")).toHaveCount(16);
  await expect(page.locator(".game-card__portrait")).toHaveCount(16);
  await expect(page.locator("[data-card-id='abraham_lincoln'] .game-card__title")).toHaveText("Abraham Lincoln");
  await expect(page.locator("[data-card-id='abraham_lincoln'] .game-card__portrait")).toHaveCSS("background-image", /rulers-portrait-atlas\.webp/);
});

test("standalone PNG visuals and mask-backed cutouts have a visible image area", async ({ page }) => {
  await page.goto("/");
  const pngResponse = page.waitForResponse((response) => response.url().endsWith("/assets/cards/future-cutout-sample.png"));
  await page.evaluate(() => {
    document.querySelector("#screen").innerHTML = `
      <button class="game-card" data-card-shape="cutout" data-card-has-mask="true"
        style="--card-mask:url('/assets/cards/future-cutout-mask.svg')">
        <span class="game-card__visual game-card__image" style="--card-image:url('/assets/cards/future-cutout-sample.png')"></span>
        <span class="game-card__title">Future card</span>
      </button>`;
  });
  expect((await pngResponse).ok()).toBe(true);
  const visual = page.locator(".game-card__image");
  await expect(visual).toHaveJSProperty("clientHeight", 82);
  await expect(visual).toHaveCSS("background-image", /\/assets\/cards\/future-cutout-sample\.png/);
  await expect(page.locator(".game-card")).toHaveCSS("mask-image", /\/assets\/cards\/future-cutout-mask\.svg/);
});

import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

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
  const layout = await page.locator(".card-tray__cards").evaluate((surface) => {
    const boxes = [...surface.querySelectorAll(".game-card")].map((card) => card.getBoundingClientRect());
    return {
      overlaps: boxes.some((box, index) => boxes.slice(index + 1).some((other) => (
        box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom
      ))),
    };
  });
  expect(layout.overlaps).toBe(true);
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

test("ruler portrait atlas preserves the reviewed Mary illustration", async () => {
  const atlas = await readFile(new URL("../assets/cards/rulers-portrait-atlas.webp", import.meta.url));
  const hash = createHash("sha256").update(atlas).digest("hex");

  expect(hash).toBe("a5953ad242201200bc6021c75a95c62eb938f9c519cfd93ab425c03b46aad507");
});

test("standalone PNG visuals and mask-backed cutouts have a visible image area", async ({ page }) => {
  await page.goto("/");
  const pngResponse = page.waitForResponse((response) => response.url().endsWith("/assets/cards/future-cutout-sample.png"));
  await page.evaluate(async () => {
    const app = await import("/js/app.js");
    const card = {
      id: "future_cutout",
      title: "Future card",
      shortTitle: "Future card",
      shape: "cutout",
      image: {
        kind: "file",
        src: "./assets/cards/future-cutout-sample.png",
        alt: "Future cutout example",
        spriteIndex: null,
        maskSrc: "./assets/cards/future-cutout-mask.svg",
      },
    };
    app.appState.currentLevel = {
      cardStatus: { future_cutout: "idle" },
      placements: { future_cutout: { position: { x: 0, y: 0, rotation: 0 }, z: 1 } },
    };
    document.querySelector("#screen").innerHTML = app.renderCard(card, "tray");
  });
  expect((await pngResponse).ok()).toBe(true);
  const visual = page.locator(".game-card__image");
  await expect(visual).toHaveJSProperty("clientHeight", 82);
  await expect(visual).toHaveCSS("background-image", /\/assets\/cards\/future-cutout-sample\.png/);
  await expect(visual).toHaveCSS("mask-image", /\/assets\/cards\/future-cutout-mask\.svg/);
  await expect(page.locator(".game-card__title")).toHaveText("Future card");
  await expect(page.locator(".game-card__title")).toBeVisible();
});

test("visual asset paths retain a deployment subdirectory", async ({ page }) => {
  await page.goto("/");
  const markup = await page.evaluate(async () => {
    const base = document.createElement("base");
    base.href = "/Sortoria/";
    document.head.prepend(base);
    const { renderCardVisual } = await import("/js/card-visuals.js");
    const app = await import("/js/app.js");
    const portraitMarkup = renderCardVisual({
      shape: "portrait",
      image: { kind: "sprite", src: "./assets/cards/rulers-portrait-atlas.webp", spriteIndex: 0, maskSrc: null },
    });
    const flagMarkup = renderCardVisual({ id: "japan", shape: "flag" });
    const cutoutCard = {
      id: "subdirectory_cutout",
      title: "Future card",
      shortTitle: "Future card",
      shape: "cutout",
      image: {
        kind: "file",
        src: "./assets/cards/future-cutout-sample.png",
        alt: "Future cutout example",
        spriteIndex: null,
        maskSrc: "./assets/cards/future-cutout-mask.svg",
      },
    };
    app.appState.currentLevel = {
      cardStatus: { subdirectory_cutout: "idle" },
      placements: { subdirectory_cutout: { position: { x: 0, y: 0, rotation: 0 }, z: 1 } },
    };
    const cutoutMarkup = app.renderCard(cutoutCard, "tray");
    return { portraitMarkup, flagMarkup, cutoutMarkup };
  });
  expect(markup.portraitMarkup).toContain("/Sortoria/assets/cards/rulers-portrait-atlas.webp");
  expect(markup.flagMarkup).toContain("/Sortoria/assets/flags/jp.svg");
  expect(markup.cutoutMarkup).toContain("/Sortoria/assets/cards/future-cutout-sample.png");
  expect(markup.cutoutMarkup).toContain("/Sortoria/assets/cards/future-cutout-mask.svg");
});

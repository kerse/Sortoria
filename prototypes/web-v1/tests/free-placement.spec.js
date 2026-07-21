import { expect, test } from "@playwright/test";
import { LEVELS } from "../js/levels.js";
import { createFreePosition, createGameState, moveCard, TRAY_ID } from "../js/game.js";

const level = LEVELS[0];

async function openLevel(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
}

async function openVisualDeck(page, levelId = "rulers_by_fate") {
  await page.goto("/");
  await page.evaluate(async (id) => {
    const app = await import("/js/app.js");
    const game = await import("/js/game.js");
    const level = app.appState.levels.find((item) => item.id === id);
    app.appState.currentLevel = game.createGameState(level, () => 0.5);
    app.appState.screen = "game";
    app.render();
  }, levelId);
}

async function dragTo(page, source, point) {
  await source.evaluate((element) => { element.style.zIndex = "999"; });
  const box = await source.boundingBox();
  await page.mouse.move(box.x + 12, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 28, box.y + 22);
  await page.mouse.move(point.x, point.y);
  await page.mouse.up();
  await expect(page.locator(".drag-clone")).toHaveCount(0, { timeout: 1000 });
}

test("state gives every card an independent material position and keeps it on a move", () => {
  const state = createGameState(level, () => 0);
  const [first, second] = Object.keys(state.placements);
  expect(state.placements[first].position).toEqual(createFreePosition(first, state.placements[first].index));
  expect(state.placements[first].position).not.toEqual(state.placements[second].position);

  const position = { x: 61, y: 73, rotation: -1.4 };
  moveCard(state, level, first, "food", position);
  expect(state.placements[first]).toMatchObject({ containerId: "food", position });
  expect(state.placements[second].containerId).toBe(TRAY_ID);
});

test("cards stay freely placed, bounded, and do not make siblings reflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLevel(page);
  const traySurface = page.locator(".card-tray__cards");
  const tray = page.locator(".card-tray");
  const cards = traySurface.locator(".game-card");
  const trayOrderBefore = await cards.evaluateAll((elements) => elements.map((element) => element.dataset.cardId));
  const firstId = await cards.nth(0).getAttribute("data-card-id");
  const siblingId = await cards.nth(1).getAttribute("data-card-id");
  const sibling = page.locator(`[data-card-id='${siblingId}']`);
  const siblingBefore = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return structuredClone(appState.currentLevel.placements[id].position);
  }, siblingId);

  const trayBox = await traySurface.boundingBox();
  const source = page.locator(`[data-card-id='${firstId}']`);
  await dragTo(page, source, { x: trayBox.x + trayBox.width - 3, y: trayBox.y + trayBox.height - 3 });

  const moved = page.locator(`[data-card-id='${firstId}']`);
  const movedBox = await moved.boundingBox();
  const surfaceAfter = await traySurface.boundingBox();
  expect(movedBox.x).toBeGreaterThanOrEqual(surfaceAfter.x - 1);
  expect(movedBox.y).toBeGreaterThanOrEqual(surfaceAfter.y - 1);
  expect(movedBox.x + movedBox.width).toBeLessThanOrEqual(surfaceAfter.x + surfaceAfter.width + 1);
  expect(movedBox.y + movedBox.height).toBeLessThanOrEqual(surfaceAfter.y + surfaceAfter.height + 1);
  expect(await moved.evaluate((element) => getComputedStyle(element).position)).toBe("absolute");

  const siblingAfter = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return appState.currentLevel.placements[id].position;
  }, siblingId);
  expect(siblingAfter).toEqual(siblingBefore);
  const trayOrderAfter = await traySurface.locator(".game-card").evaluateAll((elements) => elements.map((element) => element.dataset.cardId));
  expect(trayOrderAfter).toEqual(trayOrderBefore);
  const savedPosition = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return structuredClone(appState.currentLevel.placements[id].position);
  }, firstId);

  await page.evaluate(async () => (await import("/js/app.js")).render());
  const afterRender = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return appState.currentLevel.placements[id].position;
  }, firstId);
  expect(afterRender).toEqual(savedPosition);

  const zoneSurface = page.locator("[data-container-id='food'] .game-zone__cards");
  const zoneBox = await zoneSurface.boundingBox();
  await dragTo(page, moved, { x: zoneBox.x + zoneBox.width - 2, y: zoneBox.y + zoneBox.height - 2 });
  const placed = page.locator(`[data-container-id='food'] [data-card-id='${firstId}']`);
  const placedBox = await placed.boundingBox();
  const zoneAfter = await zoneSurface.boundingBox();
  expect(placedBox.x).toBeGreaterThanOrEqual(zoneAfter.x - 1);
  expect(placedBox.y).toBeGreaterThanOrEqual(zoneAfter.y - 1);
  expect(placedBox.x + placedBox.width).toBeLessThanOrEqual(zoneAfter.x + zoneAfter.width + 1);
  expect(placedBox.y + placedBox.height).toBeLessThanOrEqual(zoneAfter.y + zoneAfter.height + 1);
});

test("the entire visible tray is a drop surface, including its lower free area", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLevel(page);
  const tray = page.locator(".card-tray");
  const surface = page.locator(".card-tray__cards");
  const card = page.locator("[data-card-id='apple']");
  const trayBox = await tray.boundingBox();
  const surfaceBox = await surface.boundingBox();
  expect(trayBox.y + trayBox.height - (surfaceBox.y + surfaceBox.height)).toBeLessThanOrEqual(12.5);

  await dragTo(page, card, { x: surfaceBox.x + surfaceBox.width / 2, y: surfaceBox.y + surfaceBox.height - 3 });
  const moved = page.locator("[data-card-id='apple']");
  const movedBox = await moved.boundingBox();
  expect(movedBox.y + movedBox.height).toBeGreaterThan(surfaceBox.y + surfaceBox.height - 80);
});

test("visual decks begin as a compact scattered tabletop without page scrolling", async ({ page }) => {
  for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
    await page.setViewportSize(viewport);
    await openVisualDeck(page);
    const deck = page.locator(".game-view--visual-deck .card-tray__cards");
    const result = await deck.evaluate((surface) => {
      const surfaceBox = surface.getBoundingClientRect();
      const cards = [...surface.querySelectorAll(".game-card")];
      const boxes = cards.map((card) => card.getBoundingClientRect());
      const overlaps = boxes.some((box, index) => boxes.slice(index + 1).some((other) => (
        box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom
      )));
      return {
        pageFits: document.documentElement.scrollHeight === document.documentElement.clientHeight,
        independentlyPlaced: cards.every((card) => getComputedStyle(card).position === "absolute"),
        allInside: boxes.every((box) => (
          box.left >= surfaceBox.left - 1 && box.top >= surfaceBox.top - 1
          && box.right <= surfaceBox.right + 1 && box.bottom <= surfaceBox.bottom + 1
        )),
        columns: new Set(boxes.map((box) => Math.round(box.left))).size,
        overlaps,
      };
    });
    expect(result.pageFits).toBe(true);
    expect(result.independentlyPlaced).toBe(true);
    expect(result.allInside).toBe(true);
    expect(result.columns).toBeGreaterThanOrEqual(3);
    expect(result.overlaps).toBe(true);
  }
});

test("a free-positioned card's drag clone remains exactly under the pointer", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await openLevel(page);
  const card = page.locator(".card-tray .game-card").first();
  await card.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await card.evaluate((element) => { element.style.zIndex = "999"; });
  const sourceBox = await card.boundingBox();
  const offset = { x: sourceBox.width / 2, y: sourceBox.height / 2 };
  const pointer = { x: 215, y: 230 };
  await page.mouse.move(sourceBox.x + offset.x, sourceBox.y + offset.y);
  await page.mouse.down();
  await page.mouse.move(sourceBox.x + offset.x + 14, sourceBox.y + offset.y + 12);
  await page.mouse.move(pointer.x, pointer.y);
  const clone = page.locator(".drag-clone");
  await expect(clone).toHaveCount(1);
  const cloneBox = await clone.boundingBox();
  expect(Math.abs(cloneBox.x - (pointer.x - offset.x))).toBeLessThanOrEqual(3);
  expect(Math.abs(cloneBox.y - (pointer.y - offset.y))).toBeLessThanOrEqual(3);
  await page.mouse.up();
  await expect(clone).toHaveCount(0);
});

test("a portrait drag clone keeps the source card's border-box dimensions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openVisualDeck(page);
  const source = page.locator("[data-card-id='richard_iii']");
  await source.evaluate((element) => { element.style.zIndex = "999"; });
  const sourceBox = await source.boundingBox();
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(sourceBox.x + sourceBox.width / 2 + 12, sourceBox.y + sourceBox.height / 2 + 12);

  const dimensions = await page.evaluate(() => {
    const sourceCard = document.querySelector("[data-card-id='richard_iii']");
    const clone = document.querySelector(".drag-clone");
    return {
      source: { width: sourceCard.offsetWidth, height: sourceCard.offsetHeight },
      clone: { width: clone.offsetWidth, height: clone.offsetHeight },
    };
  });
  expect(dimensions.clone).toEqual(dimensions.source);
  await page.mouse.up();
  await expect(page.locator(".drag-clone")).toHaveCount(0);
});

test("a tap leaves a free-positioned card in place", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLevel(page);
  const cardId = await page.evaluate(async () => {
    const { appState } = await import("/js/app.js");
    return Object.entries(appState.currentLevel.placements)
      .filter(([, placement]) => placement.containerId === "tray")
      .sort(([, left], [, right]) => right.position.y - left.position.y)[0][0];
  });
  const card = page.locator(`[data-card-id='${cardId}']`);
  await card.scrollIntoViewIfNeeded();
  const before = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return structuredClone(appState.currentLevel.placements[id]);
  }, cardId);
  await card.click();
  const after = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return appState.currentLevel.placements[id];
  }, cardId);
  expect(after).toEqual(before);
});

test("a new game scatters cards from a seed while a rerender preserves the measured positions", async ({ page }) => {
  await openLevel(page);
  const layouts = await page.evaluate(async () => {
    const { createGameState } = await import("/js/game.js");
    const { LEVELS } = await import("/js/levels.js");
    const level = LEVELS[1];
    const seeded = (value) => () => value;
    const first = createGameState(level, seeded(0.1));
    const second = createGameState(level, seeded(0.9));
    return {
      first: Object.fromEntries(Object.entries(first.placements).map(([id, placement]) => [id, placement.position])),
      second: Object.fromEntries(Object.entries(second.placements).map(([id, placement]) => [id, placement.position])),
    };
  });
  expect(layouts.first).not.toEqual(layouts.second);
  expect(new Set(Object.values(layouts.first).map((position) => `${position.x}:${position.y}`)).size).toBeGreaterThan(8);

  const before = await page.evaluate(async () => structuredClone((await import("/js/app.js")).appState.currentLevel.placements));
  await page.evaluate(async () => (await import("/js/app.js")).render());
  const after = await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.placements);
  expect(after).toEqual(before);
});

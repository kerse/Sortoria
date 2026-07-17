import { expect, test } from "@playwright/test";
import { LEVELS } from "../js/levels.js";
import { createFreePosition, createGameState, moveCard, TRAY_ID } from "../js/game.js";

const level = LEVELS[0];

async function openLevel(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
}

async function dragTo(page, source, point) {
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

test("tap fallback preserves a card's physical position while changing its area", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLevel(page);
  const card = page.locator(".card-tray .game-card").first();
  const cardId = await card.getAttribute("data-card-id");
  const before = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return structuredClone(appState.currentLevel.placements[id].position);
  }, cardId);
  await card.click();
  const after = await page.evaluate(async (id) => {
    const { appState } = await import("/js/app.js");
    return appState.currentLevel.placements[id].position;
  }, cardId);
  expect(after).toEqual(before);
});

import { expect, test } from "@playwright/test";
import { getAutoScrollSpeed } from "../js/drag.js";

async function openTutorial(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
}

async function dragFromTo(page, source, target, { release = true, settleMs = 40 } = {}) {
  await source.evaluate((element) => { element.style.zIndex = "999"; });
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  const start = { x: sourceBox.x + sourceBox.width / 2, y: sourceBox.y + sourceBox.height / 2 };
  const end = { x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 10, start.y + 4, { steps: 2 });
  await page.mouse.move(end.x, end.y, { steps: 8 });
  if (settleMs) await page.waitForTimeout(settleMs);
  if (release) await page.mouse.up();
  return { start, end };
}

test.beforeEach(async ({ page }) => {
  await openTutorial(page);
});

test("pointer drag creates a fixed clone, hides its source, captures state, and highlights the target", async ({ page }) => {
  const source = page.locator("[data-card-id='rice']");
  const target = page.locator("[data-container-id='food']");
  await dragFromTo(page, source, target, { release: false });

  await expect(page.locator(".drag-clone")).toHaveCount(1);
  await expect(source).toHaveClass(/is-drag-placeholder/);
  await expect(source).toHaveCSS("opacity", "0");
  await expect(target).toHaveClass(/is-drop-target/);
  const dragState = await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.activeDrag);
  expect(dragState).toMatchObject({
    pointerId: expect.any(Number),
    cardId: expect.any(String),
    sourceContainerId: "tray",
    sourceIndex: expect.any(Number),
    width: expect.any(Number),
    height: expect.any(Number),
    offsetX: expect.any(Number),
    offsetY: expect.any(Number),
    overContainerId: "food",
    started: true,
  });
  expect(await page.locator(".drag-clone").evaluate((clone) => ({ position: getComputedStyle(clone).position, pointerEvents: getComputedStyle(clone).pointerEvents }))).toEqual({ position: "fixed", pointerEvents: "none" });
  await page.mouse.up();
});

test("valid drop updates placements, rerenders, and does not check correctness", async ({ page }) => {
  const source = page.locator("[data-card-id='stone']");
  await dragFromTo(page, source, page.locator("[data-container-id='food']"));

  await expect(page.locator("[data-container-id='food'] [data-card-id='stone']")).toBeVisible();
  await expect(page.locator(".drag-clone")).toHaveCount(0, { timeout: 1000 });
  const state = await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel);
  expect(state.placements.stone.containerId).toBe("food");
  expect(state.cardStatus.stone).toBe("idle");
  expect(state.checks).toBe(0);
  expect(state.phase).toBe("playing");
});

test("pointerup recomputes the final target before a pending animation frame", async ({ page }) => {
  const source = page.locator("[data-card-id='shoe']");
  await dragFromTo(page, source, page.locator("[data-container-id='food']"), { settleMs: 0 });
  await expect(page.locator("[data-container-id='food'] [data-card-id='shoe']")).toBeVisible();
});

test("auto-scroll speed is clamped for coordinates inside and outside the viewport", () => {
  expect(getAutoScrollSpeed(-1000, 800)).toBe(-12);
  expect(getAutoScrollSpeed(1800, 800)).toBe(12);
  expect(getAutoScrollSpeed(400, 800)).toBe(0);
  expect(Math.abs(getAutoScrollSpeed(20, 800))).toBeLessThanOrEqual(12);
  expect(Math.abs(getAutoScrollSpeed(780, 800))).toBeLessThanOrEqual(12);
});

test("drop outside targets restores the original container and index", async ({ page }) => {
  const source = page.locator("[data-card-id='apple']");
  const before = await page.evaluate(async () => structuredClone((await import("/js/app.js")).appState.currentLevel.placements.apple));
  const sourceBox = await source.boundingBox();
  await page.mouse.move(sourceBox.x + 10, sourceBox.y + 10);
  await page.mouse.down();
  await page.mouse.move(sourceBox.x + 25, sourceBox.y + 10, { steps: 3 });
  await page.mouse.move(8, 8, { steps: 8 });
  await page.waitForTimeout(40);
  await page.mouse.up();
  await expect(page.locator(".drag-clone")).toHaveCount(0, { timeout: 1000 });

  const after = await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.placements.apple);
  expect(after).toEqual(before);
  await expect(page.locator("[data-container-id='tray'] [data-card-id='apple']")).toBeVisible();
});

test("pointercancel clears clone, target, placeholder, and activeDrag without moving", async ({ page }) => {
  const source = page.locator("[data-card-id='bread']");
  const before = await page.evaluate(async () => structuredClone((await import("/js/app.js")).appState.currentLevel.placements.bread));
  const points = await dragFromTo(page, source, page.locator("[data-container-id='not_food']"), { release: false });
  await source.dispatchEvent("pointercancel", { pointerId: 1, clientX: points.end.x, clientY: points.end.y });
  await page.mouse.up();

  await expect(page.locator(".drag-clone")).toHaveCount(0);
  await expect(page.locator(".is-drop-target")).toHaveCount(0);
  await expect(page.locator(".is-drag-placeholder")).toHaveCount(0);
  const after = await page.evaluate(async () => {
    const state = (await import("/js/app.js")).appState.currentLevel;
    return { activeDrag: state.activeDrag, placement: state.placements.bread, status: state.cardStatus.bread };
  });
  expect(after).toEqual({ activeDrag: null, placement: before, status: "idle" });
});

test("movement threshold prevents a clone on ordinary tap and native gestures are disabled only on cards", async ({ page }) => {
  const source = page.locator("[data-card-id='cheese']");
  const box = await source.boundingBox();
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 13, box.y + 12);
  await expect(page.locator(".drag-clone")).toHaveCount(0);
  await page.mouse.up();

  const styles = await source.evaluate((element) => ({
    touchAction: getComputedStyle(element).touchAction,
    userSelect: getComputedStyle(element).userSelect,
  }));
  expect(styles).toEqual({ touchAction: "none", userSelect: "none" });
  expect(await page.locator(".game-view").evaluate((element) => getComputedStyle(element).touchAction)).not.toBe("none");
});

test("navigating away during drag cancels all transient state", async ({ page }) => {
  const source = page.locator("[data-card-id='rice']");
  await dragFromTo(page, source, page.locator("[data-container-id='food']"), { release: false });
  await page.evaluate(async () => {
    const { navigate, SCREENS } = await import("/js/app.js");
    navigate(SCREENS.LEVEL_SELECT);
  });
  await page.mouse.up();

  await expect(page.getByRole("heading", { name: "Choose a table" })).toBeVisible();
  await expect(page.locator(".drag-clone")).toHaveCount(0);
  expect(await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.activeDrag)).toBeNull();
});

test("lost pointer capture and native drag/context events cleanly stay under app control", async ({ page }) => {
  const source = page.locator("[data-card-id='book']");
  await dragFromTo(page, source, page.locator("[data-container-id='food']"), { release: false });
  await source.dispatchEvent("lostpointercapture", { pointerId: 1 });
  await page.mouse.up();
  await expect(page.locator(".drag-clone")).toHaveCount(0);
  expect(await page.evaluate(async () => (await import("/js/app.js")).appState.currentLevel.activeDrag)).toBeNull();

  const prevented = await source.evaluate((element) => {
    const dragEvent = new Event("dragstart", { bubbles: true, cancelable: true });
    const contextEvent = new Event("contextmenu", { bubbles: true, cancelable: true });
    element.dispatchEvent(dragEvent);
    element.dispatchEvent(contextEvent);
    return { drag: dragEvent.defaultPrevented, context: contextEvent.defaultPrevented };
  });
  expect(prevented).toEqual({ drag: true, context: true });
});

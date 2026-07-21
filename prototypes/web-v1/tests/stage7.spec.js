import { expect, test } from "@playwright/test";
import {
  clearProgress,
  createEmptyProgress,
  getStorageWarning,
  isValidProgress,
  loadProgress,
  PROGRESS_KEY,
  recordCompletion,
} from "../js/storage.js";

class MemoryStorage {
  constructor(initial = {}) {
    this.values = new Map(Object.entries(initial));
  }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}

const fixedDates = [
  new Date("2026-01-01T00:00:00.000Z"),
  new Date("2026-01-02T00:00:00.000Z"),
  new Date("2026-01-03T00:00:00.000Z"),
];

test("versioned storage validates shape and safely resets corrupt data", () => {
  const storage = new MemoryStorage({ [PROGRESS_KEY]: "not-json" });
  expect(loadProgress({ storage })).toEqual(createEmptyProgress());
  expect(getStorageWarning()).toContain("invalid");

  storage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, completedLevels: { unknown: { status: "perfect" } } }));
  expect(loadProgress({ storage })).toEqual(createEmptyProgress());
  expect(isValidProgress({ version: 1, completedLevels: {} })).toBe(true);
  expect(isValidProgress({ version: 2, completedLevels: {} })).toBe(false);
});

test("completion persists immediately and never degrades status or best checks", () => {
  const storage = new MemoryStorage();
  let progress = createEmptyProgress();
  progress = recordCompletion(progress, "edible_or_not", "perfect", 1, { storage, now: () => fixedDates[0] });
  progress = recordCompletion(progress, "edible_or_not", "solved", 3, { storage, now: () => fixedDates[1] });
  progress = recordCompletion(progress, "edible_or_not", "solved", 2, { storage, now: () => fixedDates[2] });

  expect(progress.completedLevels.edible_or_not).toEqual({
    status: "perfect",
    bestChecks: 1,
    completedAt: fixedDates[0].toISOString(),
    lastPlayedAt: fixedDates[2].toISOString(),
  });
  expect(JSON.parse(storage.getItem(PROGRESS_KEY))).toEqual(progress);
  expect([...storage.values.keys()]).toEqual([PROGRESS_KEY]);
});

test("unavailable localStorage continues with an in-memory session fallback", () => {
  const safe = new MemoryStorage();
  clearProgress({ storage: safe });
  const unavailable = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
    removeItem() { throw new Error("blocked"); },
  };

  let progress = loadProgress({ storage: unavailable });
  expect(progress).toEqual(createEmptyProgress());
  progress = recordCompletion(progress, "edible_or_not", "solved", 2, { storage: unavailable, now: () => fixedDates[0] });
  expect(getStorageWarning()).toContain("in memory");
  expect(loadProgress({ storage: unavailable })).toEqual(progress);
});

test("reset removes only the Sortwise progress key", () => {
  const storage = new MemoryStorage({ [PROGRESS_KEY]: "{}", unrelated: "keep" });
  expect(clearProgress({ storage })).toEqual(createEmptyProgress());
  expect(storage.getItem(PROGRESS_KEY)).toBeNull();
  expect(storage.getItem("unrelated")).toBe("keep");
});

async function completeTutorialPerfectly(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
  await page.evaluate(async () => {
    const app = await import("/js/app.js");
    const game = await import("/js/game.js");
    const level = app.appState.levels[0];
    for (const item of level.cards) game.moveCard(app.appState.currentLevel, level, item.id, item.correctCategoryId);
    app.render();
  });
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("heading", { name: "Perfect" })).toBeVisible();
}

test("saved completion survives reload and reopening a page in the same browser context", async ({ page, context }) => {
  await completeTutorialPerfectly(page);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PROGRESS_KEY);
  expect(stored.completedLevels.edible_or_not.status).toBe("perfect");
  expect(stored.completedLevels.edible_or_not.bestChecks).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: "Start sorting" }).click();
  await expect(page.getByLabel("1 of 8 levels complete")).toContainText("1 / 8");
  await expect(page.locator("[data-level-id='edible_or_not']")).toHaveAttribute("data-status", "perfect");
  await expect(page.locator("[data-level-id='animals_by_class']")).toHaveAttribute("data-status", "available");

  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await reopened.getByRole("button", { name: "Start sorting" }).click();
  await expect(reopened.getByLabel("1 of 8 levels complete")).toBeVisible();
});

test("corrupt browser storage does not break startup and shows a quiet warning", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((key) => localStorage.setItem(key, "{broken"), PROGRESS_KEY);
  await page.reload();

  await expect(page.getByRole("heading", { name: "Sort the world." })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("invalid");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await expect(page.getByLabel("0 of 8 levels complete")).toBeVisible();
});

test("confirmed UI reset removes Sortwise data and keeps unrelated localStorage", async ({ page }) => {
  await completeTutorialPerfectly(page);
  await page.evaluate(() => localStorage.setItem("unrelated", "keep"));
  await page.getByRole("button", { name: "Level list" }).click();
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();

  expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("unrelated"))).toBe("keep");
  await expect(page.getByLabel("0 of 8 levels complete")).toBeVisible();
});

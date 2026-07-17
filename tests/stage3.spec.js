import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
});

test("renders eight ordered semantic tiles with progress and unlock rules", async ({ page }) => {
  const tiles = page.locator("[data-action='open-level']");
  await expect(tiles).toHaveCount(8);
  await expect(page.getByLabel("0 of 8 levels complete")).toContainText("0 / 8");

  const labels = await tiles.evaluateAll((elements) => elements.map((element) => element.getAttribute("aria-label")));
  expect(await tiles.evaluateAll((elements) => elements.map((element) => element.dataset.levelId))).toEqual([
    "edible_or_not",
    "animals_by_class",
    "countries_by_continent",
    "world_war_ii_sides",
    "cities_by_country",
    "mythological_figures",
    "rulers_by_fate",
    "living_status",
  ]);
  expect(labels).toEqual([
    "Level 1: Can Be Eaten / Cannot Be Eaten. Difficulty 1 of 3. Ready.",
    "Level 2: Animals by Class. Difficulty 1 of 3. Locked.",
    "Level 3: Countries by Continent. Difficulty 1 of 3. Locked.",
    "Level 4: World War II Sides. Difficulty 2 of 3. Locked.",
    "Level 5: Cities by Country. Difficulty 1 of 3. Locked.",
    "Level 6: Mythological Figures. Difficulty 1 of 3. Locked.",
    "Level 7: Rulers by Fate. Difficulty 3 of 3. Locked.",
    "Level 8: Living / Non-Living / Once Living. Difficulty 2 of 3. Locked.",
  ]);
  const visibleText = await tiles.evaluateAll((elements) => elements.map((element) => element.textContent.replace(/\s+/g, " ").trim()));
  [
    "Sort everyday things into food and not food.",
    "Sort animals into biological classes.",
    "Place each country on its continent.",
    "Sort countries by their broad wartime alignment.",
    "Match each city to its country.",
    "Sort figures by their mythological tradition.",
    "Sort rulers by how their rule or life ended.",
    "Sort things by their relationship to life.",
  ].forEach((subtitle, index) => expect(visibleText[index]).toContain(subtitle));
  expect(labels[0]).toContain("Ready");
  expect(labels.slice(1).every((label) => label.includes("Locked"))).toBe(true);
  expect(await tiles.evaluateAll((elements) => elements.map((element) => element.dataset.status))).toEqual([
    "available", "locked", "locked", "locked", "locked", "locked", "locked", "locked",
  ]);
  expect(await tiles.evaluateAll((elements) => elements.every((element) => element.tagName === "BUTTON"))).toBe(true);
  await expect(page.locator(".level-tile--available .status-badge")).toContainText("→ Ready");
});

test("a locked tile explains its unlock condition without starting a game", async ({ page }) => {
  await page.locator("[data-level-id='animals_by_class']").click();

  await expect(page.getByRole("status")).toHaveText("Complete level 1 to unlock this table.");
  await expect(page.getByRole("heading", { name: "Choose a table" })).toBeVisible();
});

test("an available tile creates fresh state and becomes incomplete on return", async ({ page }) => {
  const firstLevel = page.locator("[data-level-id='edible_or_not']");
  await firstLevel.click();
  await expect(page.getByRole("heading", { name: "Can Be Eaten / Cannot Be Eaten" })).toBeVisible();

  await page.evaluate(async () => {
    const { appState } = await import("/js/app.js");
    appState.currentLevel.placements.apple = "food";
    appState.currentLevel.checks = 2;
  });
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.locator("[data-level-id='edible_or_not']")).toHaveAttribute("aria-label", /In progress/);

  await page.locator("[data-level-id='edible_or_not']").click();
  const freshState = await page.evaluate(async () => {
    const { appState } = await import("/js/app.js");
    return appState.currentLevel;
  });
  expect(Object.values(freshState.placements).every((placement) => placement.containerId === "tray")).toBe(true);
  expect(Object.values(freshState.placements).map((placement) => placement.index).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(freshState.checks).toBe(0);
});

test("perfect, solved, incomplete, and locked statuses use text and symbols", async ({ page }) => {
  await page.evaluate(async () => {
    const { appState, render } = await import("/js/app.js");
    appState.progress = {
      edible_or_not: { started: true, bestResult: "perfect" },
      animals_by_class: { started: true, bestResult: "solved" },
      countries_by_continent: { started: true },
    };
    render();
  });

  await expect(page.getByLabel("2 of 8 levels complete")).toContainText("2 / 8");
  await expect(page.locator("[data-level-id='edible_or_not']")).toHaveAttribute("aria-label", /Perfect/);
  await expect(page.locator("[data-level-id='animals_by_class']")).toHaveAttribute("aria-label", /Solved/);
  await expect(page.locator("[data-level-id='countries_by_continent']")).toHaveAttribute("aria-label", /In progress/);
  await expect(page.locator("[data-level-id='world_war_ii_sides']")).toHaveAttribute("aria-label", /Locked/);
  await expect(page.locator(".level-tile--perfect .status-badge")).toContainText("★ Perfect");
  await expect(page.locator(".level-tile--solved .status-badge")).toContainText("✓ Solved");
  await expect(page.locator(".level-tile--incomplete .status-badge")).toContainText("◌ In progress");
});

test("unlock chain overrides inconsistent late progress and opens one level at a time", async ({ page }) => {
  const statuses = await page.evaluate(async () => {
    const { appState, getLevelStatus } = await import("/js/app.js");
    const levels = appState.levels;
    const inconsistent = {
      rulers_by_fate: { started: true, bestResult: "perfect" },
      living_status: { started: true, bestResult: "perfect" },
    };
    const chain = {};
    const snapshots = [];

    snapshots.push(levels.map((level) => getLevelStatus(level, inconsistent)));
    for (let index = 0; index < levels.length - 1; index += 1) {
      chain[levels[index].id] = { started: true, bestResult: "solved" };
      snapshots.push(levels.map((level) => getLevelStatus(level, chain)));
    }
    return snapshots;
  });

  expect(statuses[0][6]).toBe("locked");
  expect(statuses[0][7]).toBe("locked");
  for (let completed = 1; completed <= 7; completed += 1) {
    expect(statuses[completed][completed]).toBe("available");
    expect(statuses[completed].slice(completed + 1).every((status) => status === "locked")).toBe(true);
  }
});

test("replaying a completed level preserves its best result", async ({ page }) => {
  await page.evaluate(async () => {
    const { appState, render } = await import("/js/app.js");
    appState.progress = { edible_or_not: { started: true, bestResult: "perfect" } };
    render();
  });
  await page.locator("[data-level-id='edible_or_not']").click();

  const replay = await page.evaluate(async () => {
    const { appState } = await import("/js/app.js");
    return { best: appState.progress.edible_or_not.bestResult, current: appState.currentLevel };
  });
  expect(replay.best).toBe("perfect");
  expect(Object.values(replay.current.placements).every((placement) => placement.containerId === "tray")).toBe(true);
  expect(Object.values(replay.current.placements).map((placement) => placement.index).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(replay.current.checks).toBe(0);
});

test("reset requires confirmation and restores keyboard focus when cancelled", async ({ page }) => {
  await page.evaluate(async () => {
    const { appState, render } = await import("/js/app.js");
    appState.progress = { edible_or_not: { started: true, bestResult: "perfect" } };
    render();
  });
  const resetButton = page.getByRole("button", { name: "Reset progress" });
  await resetButton.click();

  const dialog = page.getByRole("dialog", { name: "Reset all progress?" });
  await expect(dialog).toBeVisible();
  expect(await page.locator("#screen").evaluate((element) => element.inert)).toBe(true);
  expect(await page.locator(".topbar").evaluate((element) => element.inert)).toBe(true);
  await expect(page.getByRole("button", { name: "Keep progress" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Reset", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Keep progress" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(resetButton).toBeFocused();
  expect(await page.locator("#screen").evaluate((element) => element.inert)).toBe(false);

  await resetButton.click();
  await page.getByRole("button", { name: "Keep progress" }).click();
  await expect(dialog).toBeHidden();
  await expect(resetButton).toBeFocused();
  expect(await page.evaluate(async () => (await import("/js/app.js")).appState.progress.edible_or_not.bestResult)).toBe("perfect");

  await resetButton.click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Progress reset. Level one is ready.");
  await expect(page.getByLabel("0 of 8 levels complete")).toContainText("0 / 8");
  expect(await page.evaluate(async () => (await import("/js/app.js")).appState.progress)).toEqual({});
});

test("level list remains usable at mobile widths and locked buttons activate by keyboard", async ({ page }) => {
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(dimensions.scrollWidth).toBe(dimensions.clientWidth);
    const layout = await page.locator("[data-action='open-level']").evaluateAll((elements) => ({
      clipped: elements.filter((element) => element.scrollWidth > element.clientWidth).length,
      undersized: elements.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width < 44 || rect.height < 44;
      }).length,
    }));
    expect(layout).toEqual({ clipped: 0, undersized: 0 });
  }

  const locked = page.locator("[data-level-id='animals_by_class']");
  await locked.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Complete level 1 to unlock this table.");

  const available = page.locator("[data-level-id='edible_or_not']");
  await available.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("heading", { name: "Can Be Eaten / Cannot Be Eaten" })).toBeVisible();
});

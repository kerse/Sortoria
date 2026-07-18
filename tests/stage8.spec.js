import { expect, test } from "@playwright/test";

async function openTutorial(page) {
  await page.setViewportSize({ width: 390, height: 1100 });
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
}

test("table, recessed zones, and cards have a clear physical hierarchy", async ({ page }) => {
  await openTutorial(page);
  const visuals = await page.evaluate(() => {
    const shell = getComputedStyle(document.querySelector(".app-shell"));
    const zone = getComputedStyle(document.querySelector(".game-zone"));
    const card = getComputedStyle(document.querySelector(".game-card"));
    return {
      shellBackground: shell.backgroundColor,
      zoneBackground: zone.backgroundColor,
      zoneShadow: zone.boxShadow,
      cardBackground: card.backgroundColor,
      cardRadius: Number.parseFloat(card.borderRadius),
      cardHeight: document.querySelector(".game-card").getBoundingClientRect().height,
      cardShadow: card.boxShadow,
      transition: card.transitionDuration,
    };
  });

  expect(visuals.shellBackground).not.toBe(visuals.zoneBackground);
  expect(visuals.zoneBackground).not.toBe(visuals.cardBackground);
  expect(visuals.zoneShadow).toContain("inset");
  expect(visuals.cardShadow).not.toBe("none");
  expect(visuals.cardRadius).toBeGreaterThanOrEqual(12);
  expect(visuals.cardHeight).toBeGreaterThanOrEqual(44);
  expect(visuals.transition).not.toBe("0s");
  await page.waitForTimeout(220);
  const checkBottomGap = await page.locator(".check-bar").evaluate((element) => window.innerHeight - element.getBoundingClientRect().bottom);
  expect(Math.abs(checkBottomGap)).toBeLessThanOrEqual(1);
});

test("correct and error feedback combines color, border, icon, text, and short motion", async ({ page }) => {
  await openTutorial(page);
  await page.evaluate(async () => {
    const app = await import("/js/app.js");
    const game = await import("/js/game.js");
    const level = app.appState.levels[0];
    for (const item of level.cards) game.moveCard(app.appState.currentLevel, level, item.id, item.correctCategoryId);
    game.moveCard(app.appState.currentLevel, level, "apple", "not_food");
    app.render();
  });
  await page.getByRole("button", { name: "Check" }).click();

  const error = page.locator("[data-card-id='apple']");
  const correct = page.locator("[data-card-id='bread']");
  await expect(error).toHaveAttribute("aria-label", /needs another place/);
  await expect(error.locator(".card-state-mark")).toHaveText("!");
  await expect(correct).toHaveAttribute("aria-label", /correct/);
  await expect(correct.locator(".card-state-mark")).toHaveText("✓");
  expect(await error.evaluate((element) => getComputedStyle(element).animationDuration)).toBe("0.22s");
  expect(await correct.evaluate((element) => getComputedStyle(element).animationDuration)).toBe("0.2s");
  await expect(page.getByRole("status")).toContainText("1 card needs another place");
});

test("reduced motion removes tilt and makes CSS feedback effectively instant", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTutorial(page);
  const source = page.locator("[data-card-id='stone']");
  const target = page.locator("[data-container-id='food']");
  await source.scrollIntoViewIfNeeded();
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  const sourcePoint = { x: sourceBox.x + sourceBox.width / 2, y: sourceBox.y + sourceBox.height / 2 };
  await page.mouse.move(sourcePoint.x, sourcePoint.y);
  await page.mouse.down();
  await page.mouse.move(sourcePoint.x + 12, sourcePoint.y + 8);
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2);
  await expect(page.locator(".drag-clone")).toHaveClass(/drag-clone--reduced/);
  expect(await page.locator(".drag-clone").evaluate((element) => element.style.transform)).not.toContain("rotate");
  expect(await page.locator(".screen-view").evaluate((element) => Number.parseFloat(getComputedStyle(element).animationDuration))).toBeLessThanOrEqual(0.00001);
  await page.mouse.up();
  await expect(page.locator(".drag-clone")).toHaveCount(0);
});

test("regular drag has an explicit state, instant tracking, and 140/160ms lift/drop timing", async ({ page }) => {
  await openTutorial(page);
  await page.evaluate(() => {
    window.__sortwiseAnimationDurations = [];
    const originalAnimate = Element.prototype.animate;
    Element.prototype.animate = function animateWithTimingProbe(keyframes, options) {
      window.__sortwiseAnimationDurations.push(typeof options === "number" ? options : options?.duration);
      return originalAnimate.call(this, keyframes, options);
    };
  });
  const source = page.locator("[data-card-id='shoe']");
  const target = page.locator("[data-container-id='food']");
  await source.scrollIntoViewIfNeeded();
  await source.evaluate((element) => { element.style.zIndex = "999"; });
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  const end = { x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height / 2 };
  const sourcePoint = { x: sourceBox.x + sourceBox.width / 2, y: sourceBox.y + sourceBox.height / 2 };
  await page.mouse.move(sourcePoint.x, sourcePoint.y);
  await page.mouse.down();
  await expect(source).toHaveClass(/game-card--pressed/);
  expect(await source.evaluate((element) => getComputedStyle(element).transform)).not.toBe("none");
  expect(await source.evaluate((element) => getComputedStyle(element).transitionDuration)).toBe("0s");
  await page.mouse.move(sourcePoint.x + 12, sourcePoint.y + 8);
  await page.mouse.move(end.x, end.y);

  await expect(source).toHaveClass(/game-card--dragging/);
  const cloneStyle = await page.locator(".drag-clone").evaluate((element) => ({
    transition: getComputedStyle(element).transitionDuration,
    animation: getComputedStyle(element).animationDuration,
    transform: element.style.transform,
  }));
  expect(cloneStyle.transition).toBe("0s");
  expect(cloneStyle.animation).toBe("0.14s");
  const cloneX = Number(cloneStyle.transform.match(/translate3d\(([-\d.]+)px/)[1]);
  expect(Math.abs(cloneX - (end.x - sourceBox.width / 2))).toBeLessThanOrEqual(2);

  await page.mouse.up();
  const dropDurations = await page.evaluate(() => window.__sortwiseAnimationDurations);
  expect(dropDurations).toContain(160);
  await expect(page.locator(".drag-clone")).toHaveCount(0, { timeout: 1000 });
  await expect(page.locator("[data-card-id='shoe']")).toHaveClass(/game-card--placed/);
});

test("state-only rerenders do not replay the whole-screen entrance motion", async ({ page }) => {
  await openTutorial(page);
  await page.waitForTimeout(220);
  await page.locator("[data-card-id='apple']").click();
  expect(await page.locator(".screen-view").evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  const bottomGap = await page.locator(".check-bar").evaluate((element) => window.innerHeight - element.getBoundingClientRect().bottom);
  expect(Math.abs(bottomGap)).toBeLessThanOrEqual(1);
});

test("all eight levels keep readable cards and a consistent 2–4 zone design", async ({ page }) => {
  await page.goto("/");
  const report = [];
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    for (let levelIndex = 0; levelIndex < 8; levelIndex += 1) {
      await page.evaluate(async (index) => {
        const app = await import("/js/app.js");
        const game = await import("/js/game.js");
        const level = app.appState.levels[index];
        app.appState.currentLevel = game.createGameState(level, () => 0.5);
        level.cards.forEach((item, cardIndex) => {
          if (cardIndex % 2 === 0) game.moveCard(app.appState.currentLevel, level, item.id, level.categories[cardIndex % level.categories.length].id);
        });
        app.appState.screen = app.SCREENS.GAME;
        app.render();
      }, levelIndex);
      report.push(await page.evaluate(({ index, viewport }) => {
        const level = document.querySelector("#game-title").textContent;
        const zones = [...document.querySelectorAll(".game-zone")];
        const cards = [...document.querySelectorAll(".game-card")];
        return {
          index,
          viewport,
          level,
          zoneCount: zones.length,
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          shortZone: zones.some((zone) => zone.getBoundingClientRect().height < 128),
          clippedCard: cards.some((card) => card.scrollWidth > card.clientWidth + 1 || card.scrollHeight > card.clientHeight + 1),
          smallCard: cards.some((card) => card.getBoundingClientRect().height < 44),
        };
      }, { index: levelIndex, viewport: width }));
    }
  }

  expect(report).toHaveLength(24);
  expect(report.every((entry) => !entry.overflow && !entry.shortZone && !entry.clippedCard && !entry.smallCard)).toBe(true);
  expect(new Set(report.map((entry) => entry.zoneCount))).toEqual(new Set([2, 3, 4]));
  expect(new Set(report.map((entry) => entry.level)).size).toBe(8);
});

test("core text contrast remains readable", async ({ page }) => {
  await openTutorial(page);
  const ratios = await page.evaluate(() => {
    function rgb(value) {
      return value.match(/[\d.]+/g).slice(0, 3).map(Number);
    }
    function luminance(color) {
      const channels = rgb(color).map((value) => {
        const channel = value / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }
    function ratio(element) {
      const style = getComputedStyle(element);
      const foreground = luminance(style.color);
      const background = luminance(style.backgroundColor);
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    }
    return {
      card: ratio(document.querySelector(".game-card")),
      primaryButton: ratio(document.querySelector(".primary-button")),
    };
  });
  expect(ratios.card).toBeGreaterThanOrEqual(4.5);
  expect(ratios.primaryButton).toBeGreaterThanOrEqual(4.5);
});

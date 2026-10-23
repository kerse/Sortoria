import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

async function dragCard(
  page: Page,
  cardSelector: string,
  targetSelector: string,
  targetEdge: "center" | "bottom" = "center",
  waitForSettle = true,
): Promise<void> {
  const cardLocator = page.locator(cardSelector);
  await cardLocator.scrollIntoViewIfNeeded();
  const card = await cardLocator.boundingBox();
  const target = await page.locator(targetSelector).boundingBox();
  if (!card || !target) throw new Error("Drag fixture geometry is unavailable");
  const startX = card.x + card.width / 2;
  const startY = card.y + card.height / 2;
  const targetX = target.x + target.width / 2;
  const targetY =
    targetEdge === "bottom" ? target.y + target.height - 4 : target.y + target.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 2, startY + 2);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await page.mouse.move(targetX, targetY, { steps: 6 });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  // E2E-01 gesture timing: a deliberate pause longer than the release-velocity window.
  await page.waitForTimeout(100);
  await page.mouse.up();
  if (waitForSettle) await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
}

async function dispatchTouchPointer(
  page: Page,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  x: number,
  y: number,
  pointerId: number,
  isPrimary = true,
): Promise<void> {
  await page.evaluate(
    ({ type, x, y, pointerId, isPrimary }) => {
      const target = document.elementFromPoint(x, y);
      if (!target) throw new Error(`No touch target at ${x},${y}`);
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          button: type === "pointerdown" ? 0 : -1,
          buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
          clientX: x,
          clientY: y,
          isPrimary,
          pointerId,
          pointerType: "touch",
        }),
      );
    },
    { type, x, y, pointerId, isPrimary },
  );
}

async function flickCardByTouch(
  page: Page,
  cardId: string,
  pointerId: number,
  destinationY?: number,
): Promise<void> {
  const bounds = await page.locator(`[data-card-id="${cardId}"]`).boundingBox();
  if (!bounds) throw new Error(`Missing rapid throw card: ${cardId}`);
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const viewportWidth = await page.evaluate(() => window.innerWidth);
  const direction = x > viewportWidth / 2 ? -1 : 1;
  await dispatchTouchPointer(page, "pointerdown", x, y, pointerId);
  await dispatchTouchPointer(page, "pointermove", x + direction * 18, y, pointerId);
  await dispatchTouchPointer(page, "pointermove", x + direction * 64, destinationY ?? y, pointerId);
  await dispatchTouchPointer(page, "pointerup", x + direction * 64, destinationY ?? y, pointerId);
}

async function visibleFixtureCardIds(page: Page, count: number): Promise<string[]> {
  const ids = await page.locator('[data-card-id^="fixture_card_"]').evaluateAll((cards) =>
    cards.flatMap((card) => {
      const bounds = card.getBoundingClientRect();
      const top = document
        .elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
        ?.closest<HTMLElement>("[data-card-id]");
      return top?.dataset.cardId === (card as HTMLElement).dataset.cardId
        ? [(card as HTMLElement).dataset.cardId ?? ""]
        : [];
    }),
  );
  if (ids.length < count) throw new Error(`Only ${ids.length} visible fixture cards`);
  return ids.slice(-count);
}

async function flickFixtureCard(page: Page): Promise<number> {
  const card = await page.locator('[data-card-id="fixture_card_0"]').boundingBox();
  if (!card) throw new Error("Missing inertia fixture card");
  const startX = card.x + card.width / 2;
  const startY = card.y + card.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 24, startY);
  await page.mouse.move(startX + 90, startY);
  await page.mouse.up();
  return startX + 90;
}

async function expectMinimumInteractiveTargets(page: Page): Promise<void> {
  const undersized = await page
    .locator('button:visible, input[type="checkbox"]:visible')
    .evaluateAll((targets) =>
      targets
        .map((target) => {
          const bounds = target.getBoundingClientRect();
          return {
            label: target.getAttribute("aria-label") ?? target.textContent,
            ...bounds.toJSON(),
          };
        })
        .filter(({ width, height }) => width < 44 || height < 44),
    );
  expect(undersized).toEqual([]);
}

async function completeGameplayWithAccessibleMove(page: Page): Promise<void> {
  await page.locator('[data-card-id="apple"]').click();
  await page.locator('[data-destination-id="food"]').click();
  await page.locator('[data-card-id="stone"]').click();
  await page.locator('[data-destination-id="not_food"]').click();
  await page.getByTestId("check-session").click();
  await expect(page.getByTestId("gameplay-result")).toBeVisible();
}

test("production entry serves and persists the approved offline vertical slice", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Sortoria");
  await expect(page.locator("#gameplay-root h1")).toHaveText("Can Be Eaten / Cannot Be Eaten");
  await expect(page.locator("[data-card-id]")).toHaveCount(8);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  for (const cardId of ["apple", "bread", "cheese", "rice"]) {
    await page.locator(`[data-card-id="${cardId}"]`).focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-destination-id="food"]').click();
  }
  for (const cardId of ["stone", "candle", "book", "shoe"]) {
    await page.locator(`[data-card-id="${cardId}"]`).focus();
    await page.keyboard.press("Enter");
    await page.locator('[data-destination-id="not_food"]').click();
  }
  await page.getByTestId("check-session").click();
  await expect(page.getByTestId("gameplay-result")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("sortoria.progress.primary")))
    .not.toBeNull();
  const stored = await page.evaluate(() => localStorage.getItem("sortoria.progress.primary"));
  expect(stored).toContain("edible_or_not");
  expect(consoleErrors).toEqual([]);
});

test("production gameplay keeps two label-backed destinations above a fixed sorting table", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/");
  const food = page.locator('[data-container-id="food"]');
  const notFood = page.locator('[data-container-id="not_food"]');
  const tray = page.locator(".table-container--tray");
  const foodBounds = await food.boundingBox();
  const notFoodBounds = await notFood.boundingBox();
  const trayBounds = await tray.boundingBox();
  if (!foodBounds || !notFoodBounds || !trayBounds) throw new Error("Missing gameplay layout");
  expect(Math.abs(foodBounds.y - notFoodBounds.y)).toBeLessThan(1);
  expect(notFoodBounds.x).toBeGreaterThan(foodBounds.x + foodBounds.width - 1);
  expect(notFoodBounds.x - (foodBounds.x + foodBounds.width)).toBeLessThanOrEqual(5);
  expect(foodBounds.height).toBeLessThanOrEqual(852 / 3);
  expect(trayBounds.y).toBeGreaterThan(foodBounds.y + foodBounds.height);
  expect(trayBounds.height).toBeGreaterThan(foodBounds.height * 1.9);
  await expect(food).toHaveCSS("border-top-width", "0px");
  expect(await page.locator('[data-cards-for="food"] > .table-container__heading').count()).toBe(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight),
  ).toBe(true);

  const card = page.locator('[data-card-id="shoe"]');
  const cardBounds = await card.boundingBox();
  const labelBounds = await food.locator(".table-container__heading").boundingBox();
  if (!cardBounds || !labelBounds) throw new Error("Missing label drop geometry");
  await page.mouse.move(cardBounds.x + cardBounds.width / 2, cardBounds.y + cardBounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    labelBounds.x + labelBounds.width / 2,
    labelBounds.y + labelBounds.height / 2,
    {
      steps: 6,
    },
  );
  // E2E-01 gesture timing: place on the label without carrying flick velocity.
  await page.waitForTimeout(100);
  await page.mouse.up();
  await expect(card.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "food",
  );
});

test("renderer spike completes its 360px max-font scripted trace", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/spike.html?autorun=1&fontScale=2");
  await expect(page.locator("[data-card-id]")).toHaveCount(18);
  const output = page.getByTestId("spike-results");
  await expect(output).toHaveAttribute("data-complete", "true", { timeout: 10_000 });
  const metrics = JSON.parse((await output.textContent()) ?? "null") as {
    frames: number;
    durationMs: number;
    inputToFirstFrameMs: number;
    inputToFrameP95Ms: number;
    p95FrameGapMs: number;
    maxFrameGapMs: number;
    longTasks: number | null;
    longTaskSupported: boolean;
    scrollDelta: number;
    topCardId: string | null;
    heapDeltaBytes: number | null;
    heapSamplesBytes: number[] | null;
    frameGapsMs: number[];
    inputLatenciesMs: number[];
  };
  expect(metrics.frames).toBe(180);
  expect(metrics.frameGapsMs).toHaveLength(179);
  expect(metrics.inputLatenciesMs).toHaveLength(180);
  for (const samples of [metrics.frameGapsMs, metrics.inputLatenciesMs]) {
    expect(samples.every((value) => Number.isFinite(value) && value >= 0)).toBe(true);
  }
  for (const value of [
    metrics.durationMs,
    metrics.inputToFirstFrameMs,
    metrics.inputToFrameP95Ms,
    metrics.p95FrameGapMs,
    metrics.maxFrameGapMs,
  ]) {
    expect(Number.isFinite(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  }
  expect(metrics.longTasks === null).toBe(!metrics.longTaskSupported);
  if (metrics.longTasks !== null) expect(metrics.longTasks).toBeGreaterThanOrEqual(0);
  if (metrics.heapSamplesBytes !== null) {
    expect(metrics.heapSamplesBytes.length).toBeGreaterThanOrEqual(3);
    expect(metrics.heapSamplesBytes.every(Number.isFinite)).toBe(true);
    expect(metrics.heapDeltaBytes).not.toBeNull();
  }
  expect(metrics.scrollDelta).toBeGreaterThan(0);
  expect(metrics.topCardId).toBe("spike_card_17");

  const logicalLayout = await page.locator("[data-card-id]").evaluateAll((cards) =>
    cards.map((card) => ({
      id: (card as HTMLElement).dataset.cardId,
      x: (card as HTMLElement).style.getPropertyValue("--logical-x"),
      y: (card as HTMLElement).style.getPropertyValue("--logical-y"),
    })),
  );
  for (const width of [390, 430, 360]) {
    await page.setViewportSize({ width, height: width === 430 ? 900 : 800 });
    const geometry = await page.getByTestId("spike-surface").evaluate((surface) => {
      const bounds = surface.getBoundingClientRect();
      const cards = Array.from(surface.querySelectorAll<HTMLElement>("[data-card-id]"));
      return {
        documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
        surfaceOverflow: surface.scrollWidth - surface.clientWidth,
        reachableCards: cards.filter((card) => {
          const boundsOfCard = card.getBoundingClientRect();
          return boundsOfCard.left >= bounds.left && boundsOfCard.right <= bounds.right;
        }).length,
      };
    });
    expect(geometry.documentOverflow).toBeLessThanOrEqual(0);
    expect(geometry.surfaceOverflow).toBeLessThanOrEqual(0);
    expect(geometry.reachableCards).toBe(18);
  }
  await expect(page.locator("[data-card-id]")).toHaveCount(18);
  expect(
    await page.locator("[data-card-id]").evaluateAll((cards) =>
      cards.map((card) => ({
        id: (card as HTMLElement).dataset.cardId,
        x: (card as HTMLElement).style.getPropertyValue("--logical-x"),
        y: (card as HTMLElement).style.getPropertyValue("--logical-y"),
      })),
    ),
  ).toEqual(logicalLayout);
  expect(consoleErrors).toEqual([]);
});

test("renderer spike completes an armed manual pointer lifecycle", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/spike.html?fontScale=2&mode=manual");
  const run = page.getByTestId("run-spike");
  await expect(run).toHaveText("Arm physical-input trace");
  await run.click();
  await expect(run).toBeDisabled();

  await page.evaluate(async () => {
    const card = document.querySelector<HTMLElement>('[data-card-id="spike_card_17"]');
    const surface = document.querySelector<HTMLElement>('[data-testid="spike-surface"]');
    if (!card || !surface) throw new Error("Manual spike fixture is incomplete");
    const cardRect = card.getBoundingClientRect();
    const surfaceRect = surface.getBoundingClientRect();
    const startX = cardRect.left + cardRect.width / 2;
    const startY = cardRect.top + cardRect.height / 2;
    const dispatch = (type: string, clientX: number, clientY: number) =>
      card.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX,
          clientY,
          isPrimary: true,
          pointerId: 7,
          pointerType: "touch",
        }),
      );
    dispatch("pointerdown", startX, startY);
    dispatch("pointermove", startX + 24, surfaceRect.bottom - 4);
    dispatch("pointerup", startX + 24, surfaceRect.bottom - 4);
  });

  const output = page.getByTestId("spike-results");
  await expect(output).toHaveAttribute("data-complete", "true");
  const metrics = JSON.parse((await output.textContent()) ?? "null") as {
    frames: number;
    inputToFirstFrameMs: number;
    inputToFrameP95Ms: number;
    scrollDelta: number;
    topCardId: string | null;
  };
  expect(metrics.frames).toBe(1);
  expect(metrics.inputToFirstFrameMs).toBeGreaterThanOrEqual(0);
  expect(metrics.inputToFrameP95Ms).toBeGreaterThanOrEqual(0);
  expect(metrics.scrollDelta).toBeGreaterThan(0);
  expect(metrics.topCardId).toBe("spike_card_17");
  await expect(run).toBeEnabled();
});

test("production tabletop renderer preserves card identity, focus and safe content", async ({
  page,
}) => {
  await page.goto("/renderer.html?unsafe=1");
  await expect(page.getByTestId("tabletop")).toHaveAttribute("aria-label", "Sorting table");
  await expect(page.locator("[data-container-id]")).toHaveCount(3);
  await expect(page.locator("[data-card-id]")).toHaveCount(18);
  expect(
    await page
      .locator("[data-shape]")
      .evaluateAll((cards) => [
        ...new Set(cards.map((card) => (card as HTMLElement).dataset.shape)),
      ]),
  ).toEqual(expect.arrayContaining(["rectangle", "circle", "portrait", "flag", "cutout"]));

  const first = page.locator('[data-card-id="fixture_card_0"]');
  await expect(first).toHaveText('<img src=x onerror="alert(1)">');
  await expect(first.locator("img")).toHaveCount(0);
  const overlap = await page.evaluate(() => {
    const lower = document.querySelector<HTMLElement>('[data-card-id="fixture_card_16"]');
    const upper = document.querySelector<HTMLElement>('[data-card-id="fixture_card_17"]');
    if (!lower || !upper) throw new Error("Missing overlap fixture cards");
    const bounds = upper.getBoundingClientRect();
    const topCard = document
      .elementsFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
      .map((element) => element.closest<HTMLElement>("[data-card-id]"))
      .find((element) => element !== null);
    return {
      lowerZ: getComputedStyle(lower).zIndex,
      upperZ: getComputedStyle(upper).zIndex,
      topCardId: topCard?.dataset.cardId ?? null,
    };
  });
  expect(overlap).toEqual({ lowerZ: "16", upperZ: "17", topCardId: "fixture_card_17" });
  await first.focus();
  const firstHandle = await first.elementHandle();
  if (!firstHandle) throw new Error("Missing fixture card handle");
  await page.evaluate(() => window.rendererFixture.update());
  expect(
    await page.evaluate(
      (before) => document.querySelector('[data-card-id="fixture_card_0"]') === before,
      firstHandle,
    ),
  ).toBe(true);
  await expect(first).toBeFocused();
  await expect(first.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "food",
  );
  await expect(page.locator('[data-card-id="fixture_card_1"]')).toHaveAttribute(
    "data-feedback",
    "incorrect",
  );
  await expect(page.locator('[data-card-id="fixture_card_1"]')).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.locator('[data-card-id="fixture_card_1"]')).toHaveAttribute(
    "aria-label",
    /Incorrect placement/u,
  );
  await expect(page.locator('[data-card-id="fixture_card_1"] .table-card__feedback')).toHaveText(
    "⚠ Incorrect placement",
  );
});

test("production tabletop renderer remains reachable across responsive max-font layouts", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/renderer.html?pseudo=1&fontScale=2");
  const initialLogical = await page.locator("[data-card-id]").evaluateAll((cards) =>
    cards.map((card) => ({
      id: (card as HTMLElement).dataset.cardId,
      x: (card as HTMLElement).style.getPropertyValue("--logical-x"),
      y: (card as HTMLElement).style.getPropertyValue("--logical-y"),
    })),
  );
  for (const width of [360, 390, 430, 360]) {
    await page.setViewportSize({ width, height: width === 430 ? 900 : 800 });
    const readGeometry = () =>
      page.getByTestId("tabletop").evaluate((tabletop) => {
        const cards = Array.from(tabletop.querySelectorAll<HTMLElement>("[data-card-id]"));
        return {
          documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
          reachable: cards.filter((card) => {
            const container = card.parentElement?.getBoundingClientRect();
            const bounds = card.getBoundingClientRect();
            if (!container) return false;
            const tray = card.closest(".table-container--tray") !== null;
            if (tray) {
              const visibleWidth = Math.max(
                0,
                Math.min(bounds.right, container.right) - Math.max(bounds.left, container.left),
              );
              const visibleHeight = Math.max(
                0,
                Math.min(bounds.bottom, container.bottom) - Math.max(bounds.top, container.top),
              );
              return (
                bounds.top >= container.top - 0.5 &&
                visibleWidth >= bounds.width * 0.7 &&
                visibleHeight >= bounds.height * 0.7
              );
            }
            return (
              bounds.left >= container.left - 0.5 &&
              bounds.right <= container.right + 0.5 &&
              bounds.top >= container.top - 0.5 &&
              bounds.bottom <= container.bottom + 0.5
            );
          }).length,
        };
      });
    await expect.poll(async () => (await readGeometry()).reachable).toBe(18);
    const geometry = await readGeometry();
    expect(geometry.documentOverflow).toBeLessThanOrEqual(0);
  }
  await expect
    .poll(() =>
      page
        .locator("[data-cards-for]")
        .evaluateAll((surfaces) =>
          surfaces.every((surface) => (surface as HTMLElement).dataset.resizeObserved === "true"),
        ),
    )
    .toBe(true);
  expect(
    await page.locator("[data-card-id]").evaluateAll((cards) =>
      cards.map((card) => ({
        id: (card as HTMLElement).dataset.cardId,
        x: (card as HTMLElement).style.getPropertyValue("--logical-x"),
        y: (card as HTMLElement).style.getPropertyValue("--logical-y"),
      })),
    ),
  ).toEqual(initialLogical);
  await expect(page.locator('[data-card-id="fixture_card_0"]')).toHaveCSS(
    "transition-property",
    "opacity",
  );
  await expect(page.locator('[data-card-id="fixture_card_0"]')).toHaveCSS("user-select", "none");
  await expect(page.locator('[data-card-id="fixture_card_0"]')).toHaveAttribute(
    "draggable",
    "false",
  );
});

test("pointer controller commits mouse drops and lower-edge tray coordinates", async ({ page }) => {
  await page.goto("/renderer.html");
  const card = '[data-card-id="fixture_card_17"]';
  await dragCard(page, card, '[data-cards-for="food"]');
  await expect(page.locator(`${card}[data-dragging]`)).toHaveCount(0);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(
    page.locator(card).locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "food");
  const firstDrop = await page.evaluate(() => window.rendererFixture.lastDrop);
  expect(firstDrop).toEqual(
    expect.objectContaining({ cardId: "fixture_card_17", containerId: "food" }),
  );
  expect(Number.isInteger(firstDrop?.x)).toBe(true);
  expect(Number.isInteger(firstDrop?.y)).toBe(true);
  expect(firstDrop?.x).toBeGreaterThanOrEqual(0);
  expect(firstDrop?.x).toBeLessThanOrEqual(10_000);
  expect(firstDrop?.y).toBeGreaterThanOrEqual(0);
  expect(firstDrop?.y).toBeLessThanOrEqual(10_000);
  expect(typeof firstDrop?.rotation).toBe("number");
  expect(
    Number(
      await page
        .locator(card)
        .evaluate((element) =>
          (element as HTMLElement).style.getPropertyValue("--card-rotation").replace("deg", ""),
        ),
    ),
  ).toBeCloseTo(firstDrop?.rotation ?? Number.NaN, 2);

  await dragCard(page, card, '[data-cards-for="table"]', "bottom");
  await expect(
    page.locator(card).locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "table");
  const lowerEdgeDrop = await page.evaluate(() => window.rendererFixture.lastDrop);
  expect(lowerEdgeDrop?.containerId).toBe("table");
  expect(lowerEdgeDrop?.y).toBeGreaterThan(9000);
  expect(
    await page.evaluate(() => window.rendererFixture.dragEvents.map(({ type }) => type)),
  ).toEqual(expect.arrayContaining(["drag_started", "drop_committed"]));
});

test("off-center grabs hand off without a positional jump", async ({ page }) => {
  await page.goto("/renderer.html?inertia=0&slowDrop=1&landingHold=0&correctionDuration=0");
  const card = page.locator('[data-card-id="fixture_card_17"]');
  const table = page.locator('[data-cards-for="table"]');
  const before = await card.boundingBox();
  const tableBounds = await table.boundingBox();
  if (!before || !tableBounds) throw new Error("Missing handoff fixture geometry");
  const startX = before.x + before.width / 2 + 30;
  const startY = before.y + before.height / 2 + 25;
  const releaseX = tableBounds.x + tableBounds.width * 0.3;
  const releaseY = tableBounds.y + tableBounds.height * 0.62;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(releaseX, releaseY, { steps: 6 });
  // E2E-01 gesture timing: isolate off-center handoff from release momentum.
  await page.waitForTimeout(100);
  await page.mouse.up();
  const layer = page.locator('[data-drag-layer-for="fixture_card_17"]');
  await expect
    .poll(
      () =>
        layer.evaluate((element) =>
          (element as HTMLElement).style.getPropertyValue("--drag-height"),
        ),
      { intervals: [10] },
    )
    .toBe("0");
  const finalLayerBounds = await layer.boundingBox();
  await expect(layer).toHaveCount(0);
  const finalCardBounds = await card.boundingBox();
  if (!finalLayerBounds || !finalCardBounds) throw new Error("Missing handoff result geometry");
  expect(Math.abs(finalCardBounds.x - finalLayerBounds.x)).toBeLessThan(1);
  expect(Math.abs(finalCardBounds.y - finalLayerBounds.y)).toBeLessThan(1);
  expect(Math.abs(finalCardBounds.width - finalLayerBounds.width)).toBeLessThan(0.75);
  expect(Math.abs(finalCardBounds.height - finalLayerBounds.height)).toBeLessThan(0.75);
});

test("two and three rapid throws keep independent motion layers and commit every card", async ({
  page,
}) => {
  await page.goto("/renderer.html?slowDropMs=1000&landingHold=80&correctionDuration=80");
  const cardIds = await visibleFixtureCardIds(page, 3);
  for (const [index, cardId] of cardIds.entries()) {
    // Throw clear of the remaining cards: released layers are now touchable.
    await flickCardByTouch(page, cardId, 200 + index, 100);
    await expect(page.locator("[data-drag-layer-for]")).toHaveCount(index + 1);
  }

  const layers = page.locator("[data-drag-layer-for]");
  expect(
    await layers.evaluateAll((items) => items.map((item) => item.dataset.dragLayerFor)),
  ).toEqual(cardIds);
  const layerZ = await layers.evaluateAll((items) =>
    items.map((item) => Number(getComputedStyle(item).zIndex)),
  );
  expect(layerZ).toEqual([...layerZ].sort((left, right) => left - right));

  await expect(layers).toHaveCount(0);
  await expect(page.locator("[data-card-id][data-dragging]")).toHaveCount(0);
  const drops = await page.evaluate(() => window.rendererFixture.drops);
  expect(drops.map(({ cardId }) => cardId)).toEqual(cardIds);
  expect(new Set(drops.map(({ cardId }) => cardId)).size).toBe(3);
});

test("two touch pointers hold, move, and release different cards independently", async ({
  page,
}) => {
  await page.goto("/renderer.html?slowDropMs=1000&landingHold=0&correctionDuration=0");
  const [firstCardId, secondCardId] = await visibleFixtureCardIds(page, 2);
  if (!firstCardId || !secondCardId) throw new Error("Missing simultaneous touch fixtures");
  const first = await page.locator(`[data-card-id="${firstCardId}"]`).boundingBox();
  const second = await page.locator(`[data-card-id="${secondCardId}"]`).boundingBox();
  if (!first || !second) throw new Error("Missing simultaneous touch geometry");
  const viewportWidth = await page.evaluate(() => window.innerWidth);
  const gestures = [first, second].map((bounds) => {
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    return { x, y, direction: x > viewportWidth / 2 ? -1 : 1 };
  });
  const firstGesture = gestures[0];
  const secondGesture = gestures[1];
  if (!firstGesture || !secondGesture) throw new Error("Missing simultaneous gestures");

  await dispatchTouchPointer(page, "pointerdown", firstGesture.x, firstGesture.y, 260, true);
  await dispatchTouchPointer(page, "pointerdown", secondGesture.x, secondGesture.y, 261, false);
  await dispatchTouchPointer(
    page,
    "pointermove",
    firstGesture.x + firstGesture.direction * 24,
    firstGesture.y,
    260,
    true,
  );
  await dispatchTouchPointer(
    page,
    "pointermove",
    secondGesture.x + secondGesture.direction * 24,
    secondGesture.y,
    261,
    false,
  );
  await expect(page.locator('[data-motion-phase="held"]')).toHaveCount(2);

  await dispatchTouchPointer(
    page,
    "pointerup",
    firstGesture.x + firstGesture.direction * 64,
    firstGesture.y,
    260,
    true,
  );
  await expect(page.locator(`[data-drag-layer-for="${firstCardId}"]`)).not.toHaveAttribute(
    "data-motion-phase",
    "held",
  );
  await expect(page.locator(`[data-drag-layer-for="${secondCardId}"]`)).toHaveAttribute(
    "data-motion-phase",
    "held",
  );

  await dispatchTouchPointer(
    page,
    "pointermove",
    secondGesture.x + secondGesture.direction * 72,
    secondGesture.y + 12,
    261,
    false,
  );
  await dispatchTouchPointer(
    page,
    "pointerup",
    secondGesture.x + secondGesture.direction * 72,
    secondGesture.y + 12,
    261,
    false,
  );
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(2);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  expect(
    (await page.evaluate(() => window.rendererFixture.drops)).map(({ cardId }) => cardId),
  ).toEqual([firstCardId, secondCardId]);
  await expect(page.locator("[data-card-id][data-dragging]")).toHaveCount(0);
});

test("a second touch cannot capture a card already owned by another pointer", async ({ page }) => {
  await page.goto("/renderer.html?inertia=0&landingHold=0&correctionDuration=0");
  const [cardId] = await visibleFixtureCardIds(page, 1);
  if (!cardId) throw new Error("Missing exclusive touch fixture");
  const bounds = await page.locator(`[data-card-id="${cardId}"]`).boundingBox();
  if (!bounds) throw new Error("Missing exclusive touch geometry");
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await dispatchTouchPointer(page, "pointerdown", x, y, 270, true);
  await dispatchTouchPointer(page, "pointerdown", x, y, 271, false);
  await dispatchTouchPointer(page, "pointermove", x + 32, y, 270, true);
  await dispatchTouchPointer(page, "pointermove", x - 32, y, 271, false);
  await expect(page.locator(`[data-drag-layer-for="${cardId}"]`)).toHaveCount(1);
  await dispatchTouchPointer(page, "pointercancel", x + 32, y, 270, true);
  await dispatchTouchPointer(page, "pointercancel", x - 32, y, 271, false);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
});

test("cancelling a new gesture does not cancel an older card in flight", async ({ page }) => {
  await page.goto("/renderer.html?landingHold=80&correctionDuration=80");
  const [firstCardId, secondCardId] = await visibleFixtureCardIds(page, 2);
  if (!firstCardId || !secondCardId) throw new Error("Missing independent motion fixtures");
  await flickCardByTouch(page, firstCardId, 310);
  await expect(page.locator(`[data-drag-layer-for="${firstCardId}"]`)).toHaveCount(1);

  const second = await page.locator(`[data-card-id="${secondCardId}"]`).boundingBox();
  if (!second) throw new Error("Missing independently cancelled card");
  const x = second.x + second.width / 2;
  const y = second.y + second.height / 2;
  await dispatchTouchPointer(page, "pointerdown", x, y, 311);
  await dispatchTouchPointer(page, "pointermove", x + 24, y, 311);
  await expect(page.locator(`[data-drag-layer-for="${secondCardId}"]`)).toHaveCount(1);
  await dispatchTouchPointer(page, "pointercancel", x + 24, y, 311);

  await expect(page.locator(`[data-drag-layer-for="${secondCardId}"]`)).toHaveCount(0);
  await expect(page.locator(`[data-drag-layer-for="${firstCardId}"]`)).toHaveCount(1);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  expect(
    (await page.evaluate(() => window.rendererFixture.drops)).map(({ cardId }) => cardId),
  ).toEqual([firstCardId]);
  await expect(page.locator("[data-card-id][data-dragging]")).toHaveCount(0);
});

test("table projection uses side and bottom edges while keeping its top strict", async ({
  page,
}) => {
  await page.goto("/renderer.html?inertia=0&landingHold=0&correctionDuration=0");
  const table = await page.locator('[data-cards-for="table"]').boundingBox();
  const topLeft = await page.locator('[data-card-id="fixture_card_4"]').boundingBox();
  const bottomRight = await page.locator('[data-card-id="fixture_card_9"]').boundingBox();
  if (!table || !topLeft || !bottomRight) throw new Error("Missing table edge fixtures");

  const edgeOffsets = await page.locator('[data-cards-for="table"]').evaluate((surface) => {
    const left = surface.querySelector<HTMLElement>('[data-card-id="fixture_card_4"]');
    const right = surface.querySelector<HTMLElement>('[data-card-id="fixture_card_9"]');
    if (!left || !right) throw new Error("Missing projected edge cards");
    return {
      left: left.offsetLeft,
      leftWidth: left.offsetWidth,
      right: right.offsetLeft + right.offsetWidth,
      rightWidth: right.offsetWidth,
      bottom: right.offsetTop + right.offsetHeight,
      bottomHeight: right.offsetHeight,
      surfaceWidth: (surface as HTMLElement).clientWidth,
      surfaceHeight: (surface as HTMLElement).clientHeight,
    };
  });
  expect(edgeOffsets.left).toBeCloseTo(-edgeOffsets.leftWidth * 0.25, 0);
  expect(edgeOffsets.right).toBeCloseTo(
    edgeOffsets.surfaceWidth + edgeOffsets.rightWidth * 0.25,
    0,
  );
  expect(edgeOffsets.bottom).toBeCloseTo(
    edgeOffsets.surfaceHeight + edgeOffsets.bottomHeight * 0.25,
    0,
  );
  expect(topLeft.y).toBeGreaterThanOrEqual(table.y - 0.5);
  expect(topLeft.x + topLeft.width - table.x).toBeGreaterThanOrEqual(topLeft.width * 0.7);
  expect(
    await page
      .locator('[data-cards-for="table"]')
      .evaluate((surface) => getComputedStyle(surface).boxShadow),
  ).toBe("none");

  await dragCard(page, '[data-card-id="fixture_card_12"]', '[data-cards-for="food"]');
  const field = await page.locator('[data-cards-for="food"]').boundingBox();
  const placed = await page.locator('[data-card-id="fixture_card_12"]').boundingBox();
  if (!field || !placed) throw new Error("Missing strict field placement");
  expect(placed.x).toBeGreaterThanOrEqual(field.x - 0.5);
  expect(placed.y).toBeGreaterThanOrEqual(field.y - 0.5);
  expect(placed.x + placed.width).toBeLessThanOrEqual(field.x + field.width + 0.5);
  expect(placed.y + placed.height).toBeLessThanOrEqual(field.y + field.height + 0.5);
});

test("inertia settles beyond release while reduced motion commits directly", async ({ page }) => {
  await page.goto("/renderer.html");
  await page.evaluate(() => {
    document.documentElement.dataset.motionPhases = "";
    const capture = (element: Element): void => {
      if (!(element instanceof HTMLElement) || !element.matches("[data-drag-layer-for]")) return;
      const phase = element.dataset.motionPhase;
      if (!phase) return;
      const phases =
        document.documentElement.dataset.motionPhases?.split(",").filter(Boolean) ?? [];
      if (phases.at(-1) !== phase)
        document.documentElement.dataset.motionPhases = [...phases, phase].join(",");
      if (phase === "slide")
        document.documentElement.dataset.landedRotation =
          element.style.getPropertyValue("--drag-rotation");
    };
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes") capture(mutation.target as Element);
        for (const node of mutation.addedNodes) if (node instanceof Element) capture(node);
      }
    }).observe(document.body, {
      attributes: true,
      attributeFilter: ["data-motion-phase"],
      childList: true,
      subtree: true,
    });
  });
  const baseRotation = Number(
    (
      await page
        .locator('[data-card-id="fixture_card_0"]')
        .evaluate((card) => getComputedStyle(card).getPropertyValue("--card-rotation"))
    ).replace("deg", ""),
  );
  await flickFixtureCard(page);
  const movingLayer = page.locator("[data-drag-layer-for]");
  await expect(movingLayer).toHaveCount(1);
  await expect(movingLayer).toHaveAttribute("data-motion-phase", "flight");
  const initialHeight = Number(
    await movingLayer.evaluate((layer) =>
      (layer as HTMLElement).style.getPropertyValue("--drag-height"),
    ),
  );
  const initialRotation = Number(
    await movingLayer.evaluate((layer) =>
      (layer as HTMLElement).style.getPropertyValue("--drag-rotation"),
    ),
  );
  // E2E-01 gesture timing: compare two samples within the same flight.
  await page.waitForTimeout(40);
  const lowerHeight = Number(
    await movingLayer.evaluate((layer) =>
      (layer as HTMLElement).style.getPropertyValue("--drag-height"),
    ),
  );
  const laterRotation = Number(
    await movingLayer.evaluate((layer) =>
      (layer as HTMLElement).style.getPropertyValue("--drag-rotation"),
    ),
  );
  expect(lowerHeight).toBeLessThan(initialHeight);
  expect(Math.abs(laterRotation - initialRotation)).toBeGreaterThan(0.05);
  await expect(movingLayer).toHaveCount(0);
  const motionTrace = await page.locator("html").getAttribute("data-motion-phases");
  expect(motionTrace?.split(",")).toEqual(expect.arrayContaining(["flight", "slide"]));
  const landedRotation = Number(await page.locator("html").getAttribute("data-landed-rotation"));
  expect(Math.abs(landedRotation - baseRotation)).toBeGreaterThan(0.75);
  const inertialX = await page.evaluate(() => window.rendererFixture.lastDrop?.x);

  await page.goto("/renderer.html?inertia=0&landingHold=300&correctionDuration=200");
  await flickFixtureCard(page);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  const directX = await page.evaluate(() => window.rendererFixture.lastDrop?.x);
  expect(inertialX).toBeGreaterThan((directX ?? 0) + 100);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/renderer.html");
  await flickFixtureCard(page);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
});

test("majority-overlap drops rest before sliding flat into the surface", async ({ page }) => {
  await page.goto("/renderer.html?inertia=0&landingHold=300&correctionDuration=200");
  const card = page.locator('[data-card-id="fixture_card_17"]');
  const surface = page.locator('[data-cards-for="food"]');
  const cardBounds = await card.boundingBox();
  const surfaceBounds = await surface.boundingBox();
  if (!cardBounds || !surfaceBounds) throw new Error("Missing correction fixture geometry");
  const startX = cardBounds.x + cardBounds.width / 2;
  const startY = cardBounds.y + cardBounds.height / 2;
  const releaseX = surfaceBounds.x + 4;
  const releaseY = surfaceBounds.y + surfaceBounds.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(releaseX, releaseY);
  const layer = page.locator('[data-drag-layer-for="fixture_card_17"]');
  await expect(layer).toHaveCount(1);
  await page.mouse.up();
  await expect
    .poll(() => layer.getAttribute("data-motion-phase"), { intervals: [20] })
    .toBe("hold");
  const landed = await layer.boundingBox();
  expect(landed?.x ?? Number.POSITIVE_INFINITY).toBeLessThan(surfaceBounds.x);
  expect(await layer.evaluate((element) => (element as HTMLElement).style.transform)).toContain(
    "scale(1)",
  );
  expect(
    await layer.evaluate((element) =>
      (element as HTMLElement).style.getPropertyValue("--drag-height"),
    ),
  ).toBe("0");
  expect(await layer.evaluate((element) => (element as HTMLElement).style.boxShadow)).toBe(
    "var(--elevation-resting)",
  );
  await expect
    .poll(() => layer.getAttribute("data-motion-phase"), { intervals: [20] })
    .toBe("correction");
  expect(
    await layer.evaluate((element) =>
      (element as HTMLElement).style.getPropertyValue("--drag-height"),
    ),
  ).toBe("0");
  await expect(layer).toHaveCount(0);
  const corrected = await card.boundingBox();
  const finalSurface = await surface.boundingBox();
  if (!corrected || !finalSurface) throw new Error("Missing corrected drop geometry");
  expect(corrected.x).toBeGreaterThanOrEqual(finalSurface.x - 0.5);
  expect(Math.abs(corrected.width - (landed?.width ?? 0))).toBeLessThan(0.75);
  expect(Math.abs(corrected.height - (landed?.height ?? 0))).toBeLessThan(0.75);
});

test("exactly half overlap uses the nearest legal surface and never returns to the origin", async ({
  page,
}) => {
  await page.goto("/renderer.html?inertia=0&landingHold=50&correctionDuration=80");
  const card = page.locator('[data-card-id="fixture_card_17"]');
  const field = page.locator('[data-cards-for="food"]');
  const before = await card.boundingBox();
  const fieldBounds = await field.boundingBox();
  if (!before || !fieldBounds) throw new Error("Missing strict-overlap fixture geometry");
  const startX = before.x + before.width / 2;
  const startY = before.y + before.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(fieldBounds.x, fieldBounds.y + fieldBounds.height / 2);
  await page.mouse.up();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(card.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "food",
  );
  const after = await card.boundingBox();
  expect(Math.hypot((after?.x ?? 0) - before.x, (after?.y ?? 0) - before.y)).toBeGreaterThan(20);
});

test("overlap handling uses explicit focus recovery and deterministic topmost touch", async ({
  page,
}) => {
  await page.goto("/renderer.html");
  const lower = page.locator('[data-card-id="fixture_card_16"]');
  const upper = page.locator('[data-card-id="fixture_card_17"]');
  await lower.focus();
  await expect(lower).toHaveCSS("z-index", "100");
  expect(
    await lower.evaluate((card) => {
      const bounds = card.getBoundingClientRect();
      return document
        .elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
        ?.closest<HTMLElement>("[data-card-id]")?.dataset.cardId;
    }),
  ).toBe("fixture_card_16");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  const overlap = await upper.boundingBox();
  if (!overlap) throw new Error("Missing overlap recovery geometry");
  const x = overlap.x + overlap.width / 2;
  const y = overlap.y + overlap.height / 2;
  await dispatchTouchPointer(page, "pointerdown", x, y, 41);
  await dispatchTouchPointer(page, "pointerup", x, y, 41);
  await dispatchTouchPointer(page, "pointerdown", x, y, 42);
  await dispatchTouchPointer(page, "pointermove", x + 2, y + 2, 42);
  const target = await page.locator('[data-cards-for="food"]').boundingBox();
  if (!target) throw new Error("Missing overlap recovery target");
  await dispatchTouchPointer(
    page,
    "pointermove",
    target.x + target.width / 2,
    target.y + target.height / 2,
    42,
  );
  const dragLayer = page.locator('[data-drag-layer-for="fixture_card_17"]');
  await expect(dragLayer).toHaveCount(1);
  await expect(upper).toHaveCSS("opacity", "0");
  await expect(dragLayer).toHaveCSS("transition-property", "none");
  await expect(dragLayer).toHaveCSS("animation-name", "none");
  // E2E-01 gesture timing: release a stationary card after its velocity samples expire.
  await page.waitForTimeout(100);
  await dispatchTouchPointer(
    page,
    "pointerup",
    target.x + target.width / 2,
    target.y + target.height / 2,
    42,
  );
  await expect(upper).toHaveCSS("opacity", "1");
  await expect(upper.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "food",
  );
  await expect(lower.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "table",
  );
});

test("randomized overlap stacks keep every card recoverable through focus", async ({ page }) => {
  await page.goto("/renderer.html");
  const result = await page.evaluate(() => {
    const cards = [10, 11, 12].map((index) =>
      document.querySelector<HTMLElement>(`[data-card-id="fixture_card_${index}"]`),
    );
    const surface = document.querySelector<HTMLElement>('[data-cards-for="table"]');
    if (!surface || cards.some((card) => !card))
      throw new Error("Missing randomized stack fixtures");
    surface.scrollIntoView({ block: "start" });
    for (const card of surface.querySelectorAll<HTMLElement>("[data-card-id]")) {
      if (!cards.includes(card)) card.style.visibility = "hidden";
    }
    const surfaceBounds = surface.getBoundingClientRect();
    const availableWidth = Math.max(1, Math.min(surface.clientWidth, window.innerWidth) - 200);
    const availableHeight = Math.max(1, Math.min(surface.clientHeight, window.innerHeight) - 160);
    let seed = 0x5eed1234;
    const random = (): number => {
      seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
      return seed / 0x1_0000_0000;
    };
    const failures: string[] = [];
    for (let trial = 0; trial < 24; trial += 1) {
      const centerX = 100 + Math.floor(random() * availableWidth);
      const centerY = 80 + Math.floor(random() * availableHeight);
      const ordered = [...cards].sort(() => random() - 0.5) as HTMLElement[];
      ordered.forEach((card, index) => {
        card.style.left = `${centerX - card.offsetWidth / 2}px`;
        card.style.top = `${centerY - card.offsetHeight / 2}px`;
        card.style.setProperty("--card-z", String(index + 1));
      });
      const probe = ordered[0]?.getBoundingClientRect();
      if (!probe) throw new Error("Missing randomized overlap bounds");
      const x = surfaceBounds.left + centerX;
      const y = surfaceBounds.top + centerY;
      for (const card of ordered) {
        card.focus({ preventScroll: true });
        const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-card-id]");
        if (hit !== card) failures.push(`${trial}:${card.dataset.cardId}:${hit?.dataset.cardId}`);
        card.blur();
      }
    }
    return { failures, trials: 24 };
  });
  expect(result).toEqual({ failures: [], trials: 24 });
});

test("fixed viewport drag stays active at the edge and resize cancels transient geometry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await page.goto("/renderer.html");
  const card = await page.locator('[data-card-id="fixture_card_17"]').boundingBox();
  if (!card) throw new Error("Missing edge-scroll card geometry");
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await page.mouse.down();
  await page.mouse.move(180, 496, { steps: 6 });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  // E2E-01 gesture timing: observe several edge auto-scroll frames while held.
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.setViewportSize({ width: 390, height: 520 });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(page.locator("[data-dragging]")).toHaveCount(0);
  expect(await page.evaluate(() => window.rendererFixture.lastDrop)).toBeNull();
  await page.mouse.up();
});

test("orientation change cancels an active drag without committing placement", async ({ page }) => {
  await page.goto("/renderer.html");
  const card = await page.locator('[data-card-id="fixture_card_17"]').boundingBox();
  if (!card) throw new Error("Missing orientation-change card geometry");
  const x = card.x + card.width / 2;
  const y = card.y + card.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 40);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new Event("orientationchange")));
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(page.locator("[data-dragging]")).toHaveCount(0);
  expect(await page.evaluate(() => window.rendererFixture.lastDrop)).toBeNull();
  expect(await page.evaluate(() => window.rendererFixture.dragEvents.at(-1))).toEqual(
    expect.objectContaining({ type: "drag_cancelled", cardId: "fixture_card_17" }),
  );
  await page.mouse.up();
});

test("pointer controller keeps taps neutral and recovers misses onto the nearest surface", async ({
  page,
}) => {
  await page.goto("/renderer.html");
  const card = page.locator('[data-card-id="fixture_card_17"]');
  const cardBounds = await card.boundingBox();
  if (!cardBounds) throw new Error("Missing tap fixture geometry");
  await page.mouse.click(cardBounds.x + cardBounds.width / 2, cardBounds.y + cardBounds.height / 2);
  expect(await page.evaluate(() => window.rendererFixture.lastDrop)).toBeNull();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);

  await dragCard(page, '[data-card-id="fixture_card_17"]', ".tabletop__title");
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(card.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "food",
  );
  expect(await page.evaluate(() => window.rendererFixture.dragEvents.at(-1))).toEqual(
    expect.objectContaining({ type: "drop_committed", containerId: "food" }),
  );

  // Pick the card while visible, then overlap the destinations to exercise
  // ambiguous drop resolution without clicking through an opaque field.
  const held = await card.boundingBox();
  if (!held) throw new Error("Missing ambiguous-drop card");
  await page.mouse.move(held.x + held.width / 2, held.y + held.height / 2);
  await page.mouse.down();
  await page.mouse.move(held.x + held.width / 2 + 24, held.y + held.height / 2);
  await page.evaluate(() => {
    const zones = ["food", "not_food"].map((id) =>
      document.querySelector<HTMLElement>(`[data-container-id="${id}"]`),
    );
    if (zones.some((zone) => !zone)) throw new Error("Missing ambiguous drop fixtures");
    zones.forEach((zone, index) => {
      if (!zone) return;
      Object.assign(zone.style, {
        position: "fixed",
        left: "60px",
        top: "180px",
        width: "260px",
        height: "360px",
        zIndex: String(20 + index),
      });
    });
  });
  await page.mouse.move(190, 360);
  // E2E-01 gesture timing: remove momentum when testing ambiguous target geometry.
  await page.waitForTimeout(100);
  await page.mouse.up();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(card.locator("xpath=ancestor::*[@data-container-id][1]")).toHaveAttribute(
    "data-container-id",
    "food",
  );
  expect(await page.evaluate(() => window.rendererFixture.dragEvents.at(-1))).toEqual(
    expect.objectContaining({ type: "drop_committed", containerId: "food" }),
  );
});

test("pointer controller isolates simultaneous cancellation and lost-capture routes", async ({
  page,
}) => {
  await page.goto("/renderer.html");
  const [firstCardId, secondCardId] = await visibleFixtureCardIds(page, 2);
  if (!firstCardId || !secondCardId) throw new Error("Missing cancellation fixtures");
  const first = await page.locator(`[data-card-id="${firstCardId}"]`).boundingBox();
  const second = await page.locator(`[data-card-id="${secondCardId}"]`).boundingBox();
  if (!first || !second) throw new Error("Missing cancellation geometry");
  const viewportWidth = await page.evaluate(() => window.innerWidth);
  const firstPoint = {
    x: first.x + first.width / 2,
    y: first.y + first.height / 2,
    direction: first.x + first.width / 2 > viewportWidth / 2 ? -1 : 1,
  };
  const secondPoint = {
    x: second.x + second.width / 2,
    y: second.y + second.height / 2,
    direction: second.x + second.width / 2 > viewportWidth / 2 ? -1 : 1,
  };
  await dispatchTouchPointer(page, "pointerdown", firstPoint.x, firstPoint.y, 1, true);
  await dispatchTouchPointer(
    page,
    "pointermove",
    firstPoint.x + firstPoint.direction * 40,
    firstPoint.y,
    1,
    true,
  );
  await dispatchTouchPointer(page, "pointerdown", secondPoint.x, secondPoint.y, 2, false);
  await dispatchTouchPointer(
    page,
    "pointermove",
    secondPoint.x + secondPoint.direction * 40,
    secondPoint.y,
    2,
    false,
  );
  await expect(page.locator(`[data-drag-layer-for="${firstCardId}"]`)).toHaveCount(1);
  await expect(page.locator(`[data-drag-layer-for="${secondCardId}"]`)).toHaveCount(1);
  await dispatchTouchPointer(
    page,
    "pointercancel",
    firstPoint.x + firstPoint.direction * 40,
    firstPoint.y,
    1,
    true,
  );
  await expect(page.locator(`[data-drag-layer-for="${firstCardId}"]`)).toHaveCount(0);
  await expect(page.locator(`[data-drag-layer-for="${secondCardId}"]`)).toHaveCount(1);
  await dispatchTouchPointer(
    page,
    "pointercancel",
    secondPoint.x + secondPoint.direction * 40,
    secondPoint.y,
    2,
    false,
  );
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(page.locator("[data-card-id][data-dragging]")).toHaveCount(0);
  expect(await page.evaluate(() => window.rendererFixture.dragEvents.at(-1)?.type)).toBe(
    "drag_cancelled",
  );

  await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('[data-card-id="fixture_card_17"]');
    if (!card) throw new Error("Missing lost-capture fixture");
    const bounds = card.getBoundingClientRect();
    for (const [type, offset] of [
      ["pointerdown", 0],
      ["pointermove", 50],
    ] as const) {
      card.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          button: type === "pointerdown" ? 0 : -1,
          clientX: bounds.left + 20 + offset,
          clientY: bounds.top + 20 + offset,
          isPrimary: true,
          pointerId: 3,
          pointerType: "pen",
        }),
      );
    }
    card.dispatchEvent(
      new PointerEvent("lostpointercapture", {
        bubbles: true,
        isPrimary: true,
        pointerId: 3,
        pointerType: "pen",
      }),
    );
  });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);

  await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('[data-card-id="fixture_card_17"]');
    if (!card) throw new Error("Missing visibility fixture");
    const bounds = card.getBoundingClientRect();
    card.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: bounds.left + 20,
        clientY: bounds.top + 20,
        isPrimary: true,
        pointerId: 4,
        pointerType: "touch",
      }),
    );
    card.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        button: -1,
        clientX: bounds.left + 70,
        clientY: bounds.top + 70,
        isPrimary: true,
        pointerId: 4,
        pointerType: "touch",
      }),
    );
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
});

test("pointer controller contains slow, rejected and disposed routes", async ({ page }) => {
  await page.goto("/renderer.html?slowDrop=1");
  await dragCard(
    page,
    '[data-card-id="fixture_card_17"]',
    '[data-cards-for="food"]',
    "center",
    false,
  );
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await expect(
    page
      .locator('[data-card-id="fixture_card_17"]')
      .locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "food");
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);

  await page.goto("/renderer.html?rejectDrop=1");
  await dragCard(page, '[data-card-id="fixture_card_17"]', '[data-cards-for="food"]');
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(
    page
      .locator('[data-card-id="fixture_card_17"]')
      .locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "table");

  await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('[data-card-id="fixture_card_17"]');
    if (!card) throw new Error("Missing dispose fixture card");
    const bounds = card.getBoundingClientRect();
    card.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: bounds.left + 20,
        clientY: bounds.top + 20,
        isPrimary: true,
        pointerId: 9,
        pointerType: "touch",
      }),
    );
    card.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        button: -1,
        clientX: bounds.left + 80,
        clientY: bounds.top + 80,
        isPrimary: true,
        pointerId: 9,
        pointerType: "touch",
      }),
    );
    window.rendererFixture.dispose();
  });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(page.locator("[data-dragging]")).toHaveCount(0);
});

test("pending drops abort on background and controller disposal without late commits", async ({
  page,
}) => {
  const card = '[data-card-id="fixture_card_17"]';
  await page.goto("/renderer.html?slowDrop=1");
  await dragCard(page, card, '[data-cards-for="food"]', "center", false);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  // E2E-01 fault-injection settle: prove the 150 ms delayed handler cannot commit late.
  await page.waitForTimeout(180);
  await expect(
    page.locator(card).locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "table");
  expect(await page.evaluate(() => window.rendererFixture.lastDrop)).toBeNull();
  expect(
    await page.evaluate(() =>
      window.rendererFixture.dragEvents.some(({ type }) => type === "drop_committed"),
    ),
  ).toBe(false);

  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  });
  await dragCard(page, card, '[data-cards-for="food"]');
  await expect(
    page.locator(card).locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "food");

  await page.goto("/renderer.html?slowDrop=1");
  await dragCard(page, card, '[data-cards-for="food"]', "center", false);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await page.evaluate(() => window.rendererFixture.disposeController());
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  // E2E-01 fault-injection settle: prove the 150 ms delayed handler cannot commit late.
  await page.waitForTimeout(180);
  await expect(
    page.locator(card).locator("xpath=ancestor::*[@data-container-id][1]"),
  ).toHaveAttribute("data-container-id", "table");
  expect(await page.evaluate(() => window.rendererFixture.lastDrop)).toBeNull();
  expect(
    await page.evaluate(() =>
      window.rendererFixture.dragEvents.some(({ type }) => type === "drop_committed"),
    ),
  ).toBe(false);
});

test("gameplay check, correction, completion and replay preserve the best result", async ({
  page,
}) => {
  await page.goto("/gameplay.html");
  const check = page.getByTestId("check-session");
  const status = page.getByTestId("gameplay-status");
  await expect(check).toBeDisabled();
  await expect(page.getByTestId("next-level")).toBeHidden();
  await expect(status).toHaveText("2 cards left to place.");
  await expect(page.getByTestId("gameplay-explanations").locator("li")).toHaveCount(0);

  await dragCard(page, '[data-card-id="apple"]', '[data-cards-for="not_food"]');
  await dragCard(page, '[data-card-id="stone"]', '[data-cards-for="not_food"]', "center", false);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await expect(check).toBeDisabled();
  await expect(page.getByTestId("gameplay-result")).toBeHidden();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await expect(check).toBeEnabled();
  await expect(status).toHaveText("Ready to check.");
  const appleBeforeCheck = await page.locator('[data-card-id="apple"]').evaluate((card) => ({
    parent: card.parentElement?.dataset.cardsFor,
    x: (card as HTMLElement).dataset.logicalX,
    y: (card as HTMLElement).dataset.logicalY,
  }));
  await check.click();
  await expect(status).toHaveText("1 card needs another place.");
  await expect(page.locator("#gameplay-root")).toHaveAttribute(
    "data-audio-cues",
    /card_lift.*card_drop.*check_incorrect/u,
  );
  await expect(page.locator("#gameplay-root")).toHaveAttribute(
    "data-haptic-cues",
    /card_lift.*drop_target.*card_drop.*check_incorrect/u,
  );
  await expect(page.locator('[data-card-id="apple"]')).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator('[data-card-id="apple"]')).toBeFocused();
  await expect(page.getByTestId("gameplay-result")).toBeHidden();
  expect(
    await page.locator('[data-card-id="apple"]').evaluate((card) => ({
      parent: card.parentElement?.dataset.cardsFor,
      x: (card as HTMLElement).dataset.logicalX,
      y: (card as HTMLElement).dataset.logicalY,
    })),
  ).toEqual(appleBeforeCheck);

  // Recover the covered card through its keyboard action; pointer focus must not reorder piles.
  await page.locator('[data-card-id="apple"]').focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-destination-id="food"]').click();
  await expect(page.locator('[data-card-id="apple"]')).not.toHaveAttribute("aria-invalid", "true");
  await check.click();
  const result = page.getByTestId("gameplay-result");
  await expect(status).toHaveText("Level complete.");
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-audio-cues", /level_success/u);
  await expect(result).toBeVisible();
  await expect(result.getByRole("heading", { name: "Level complete" })).toBeFocused();
  await expect(page.getByTestId("gameplay-completion")).toHaveText(
    "Everything is in the right place.",
  );
  await expect(page.getByTestId("gameplay-explanations").locator("li")).toHaveText([
    "An apple is edible fruit.",
    "A stone is not food.",
  ]);
  await expect(page.getByTestId("gameplay-score")).toHaveText("Checks: 2. Best: 2.");
  await expect(check).toBeDisabled();
  await expect(page.getByTestId("next-level")).toBeEnabled();

  const stone = page.locator('[data-card-id="stone"]');
  const completedPlacement = await stone.evaluate((card) => ({
    parent: card.parentElement?.dataset.cardsFor,
    x: (card as HTMLElement).dataset.logicalX,
    y: (card as HTMLElement).dataset.logicalY,
  }));
  const completedStone = await stone.boundingBox();
  const food = await page.locator('[data-cards-for="food"]').boundingBox();
  if (!completedStone || !food) throw new Error("Missing completed flow geometry");
  await page.mouse.move(
    completedStone.x + completedStone.width / 2,
    completedStone.y + completedStone.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(food.x + food.width / 2, food.y + food.height / 2);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  expect(
    await stone.evaluate((card) => ({
      parent: card.parentElement?.dataset.cardsFor,
      x: (card as HTMLElement).dataset.logicalX,
      y: (card as HTMLElement).dataset.logicalY,
    })),
  ).toEqual(completedPlacement);
  await expect(status).toHaveText("Level complete.");
  await page.getByTestId("next-level").click();
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-next-requested", "true");

  await page.getByTestId("replay-session").click();
  await expect(result).toBeHidden();
  await expect(page.getByTestId("next-level")).toBeHidden();
  await expect(page.locator('[data-card-id="apple"]')).toBeFocused();
  await expect(check).toBeDisabled();
  await dragCard(page, '[data-card-id="apple"]', '[data-cards-for="food"]');
  await dragCard(page, '[data-card-id="stone"]', '[data-cards-for="not_food"]');
  await check.click();
  await expect(page.getByTestId("gameplay-score")).toHaveText("Checks: 1. Best: 1.");
});

test("navigation policies, modal Back order and owned reset remain deterministic", async ({
  page,
}) => {
  await page.goto("/navigation.html?firstRun=1");
  await expect(page.locator("html")).toHaveAttribute("data-settings-applied", "true");
  await expect(page.getByRole("heading", { name: "Level first_level" })).toBeVisible();
  await expect(page.getByTestId("context-onboarding")).toContainText(
    "Move each card to a category",
  );
  await expect(page.getByText(/account|notification permission/iu)).toHaveCount(0);
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.locator("#navigation-root")).toHaveAttribute("data-audio-cues", /ui_confirm/u);

  const settings = page.getByTestId("open-settings");
  await settings.focus();
  await settings.click();
  const dialog = page.getByTestId("navigation-modal");
  await expect(dialog).toHaveAttribute("role", "dialog");
  await expect(dialog.getByRole("heading", { name: "Settings" })).toBeFocused();
  await expect(page.getByTestId("navigation-page")).toHaveAttribute("inert", "");
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  await page
    .getByTestId("open-settings")
    .evaluate((button) => button.dispatchEvent(new FocusEvent("focusin", { bubbles: true })));
  await expect(dialog.getByRole("heading", { name: "Settings" })).toBeFocused();
  await dialog.getByRole("checkbox", { name: "Sound" }).uncheck();
  await dialog.getByRole("checkbox", { name: "Haptics" }).uncheck();
  await dialog.getByRole("button", { name: "Close" }).focus();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("checkbox", { name: "Sound" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(settings).toBeFocused();
  await expect(page.getByTestId("navigation-page")).not.toHaveAttribute("inert", "");

  await page.getByTestId("request-restart").click();
  await expect(dialog.getByRole("heading", { name: "Restart level?" })).toBeFocused();
  await page.evaluate(() => history.back());
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Level first_level" })).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.getByRole("heading", { name: "Levels" })).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.locator("#navigation-root")).toHaveAttribute("data-exit-requested", "true");

  await page.evaluate(() => {
    for (const suffix of ["primary", "backup", "pending", "quarantine"])
      localStorage.setItem(`sortoria.fixture.progress.${suffix}`, `owned-${suffix}`);
    localStorage.setItem("sortoria.fixture.settings.primary", "owned-settings");
    localStorage.setItem("third.party", "keep");
  });
  await page.getByTestId("request-reset").click();
  await page.getByTestId("confirm-modal").click();
  expect(
    await page.evaluate(() => ({
      progress: ["primary", "backup", "pending", "quarantine"].map((suffix) =>
        localStorage.getItem(`sortoria.fixture.progress.${suffix}`),
      ),
      settings: localStorage.getItem("sortoria.fixture.settings.primary"),
      thirdParty: localStorage.getItem("third.party"),
    })),
  ).toEqual({ progress: [null, null, null, null], settings: null, thirdParty: "keep" });
  await expect(page.locator("#navigation-root")).toHaveAttribute("data-reset-confirmed", "true");

  await page.goto("/navigation.html");
  await expect(page.getByRole("heading", { name: "Levels" })).toBeVisible();
  await expect(page.getByTestId("context-onboarding")).toHaveCount(0);
  await page.goto("/navigation.html?resume=resumed_level");
  await expect(page.getByRole("heading", { name: "Level resumed_level" })).toBeVisible();
});

test("persisted feedback settings apply before the first runtime cue", async ({ page }) => {
  await page.goto("/navigation.html");
  await page.getByTestId("open-settings").click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("#navigation-root")).toHaveAttribute("data-audio-cues", /ui_back/u);

  await page.getByTestId("open-settings").click();
  await page.getByRole("checkbox", { name: "Sound" }).uncheck();
  await page.getByRole("checkbox", { name: "Haptics" }).uncheck();
  await page.reload();
  await page.getByTestId("open-settings").click();
  await expect(page.getByRole("checkbox", { name: "Sound" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Haptics" })).not.toBeChecked();

  await page.goto("/gameplay.html");
  await page.locator('[data-card-id="apple"]').click();
  await page.locator('[data-destination-id="food"]').click();
  await expect(page.locator("#gameplay-root")).not.toHaveAttribute("data-audio-cues", /.+/u);
  await expect(page.locator("#gameplay-root")).not.toHaveAttribute("data-haptic-cues", /.+/u);

  await page.goto("/navigation.html");
  await page.getByTestId("open-settings").click();
  await page.getByRole("checkbox", { name: "Sound" }).check();
  await page.goto("/gameplay.html");
  await page.locator('[data-card-id="apple"]').click();
  await page.locator('[data-destination-id="food"]').click();
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-audio-cues", /card_drop/u);
  await expect(page.locator("#gameplay-root")).not.toHaveAttribute("data-haptic-cues", /.+/u);
});

test("progress reload, corruption, interrupted write and future version stay safe", async ({
  page,
}) => {
  const primary = "sortoria.fixture.progress.primary";
  const backup = "sortoria.fixture.progress.backup";
  const pending = "sortoria.fixture.progress.pending";
  const quarantine = "sortoria.fixture.progress.quarantine";

  await page.goto("/gameplay.html");
  await completeGameplayWithAccessibleMove(page);
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), primary),
  ).toMatchObject({
    schemaVersion: 3,
    contentVersion: "flow-fixture-1",
    bestResults: { flow_fixture: { checks: 1 } },
  });
  await page.reload();
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-progress-source", "primary");
  await expect(page.locator("#gameplay-root")).toHaveAttribute(
    "data-progress-best",
    /flow_fixture/u,
  );

  await page.evaluate(
    ({ primary, backup }) => {
      localStorage.setItem(primary, "{broken");
      localStorage.removeItem(backup);
    },
    { primary, backup },
  );
  await page.reload();
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-progress-issue", "invalid");
  expect(await page.evaluate((key) => localStorage.getItem(key), quarantine)).toBe("{broken");

  const recovered = JSON.stringify({
    schemaVersion: 3,
    contentVersion: "flow-fixture-1",
    bestResults: { flow_fixture: { checks: 4 } },
  });
  await page.evaluate(
    ({ primary, backup, pending, recovered }) => {
      localStorage.removeItem(primary);
      localStorage.removeItem(backup);
      localStorage.setItem(pending, recovered);
    },
    { primary, backup, pending, recovered },
  );
  await page.reload();
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-progress-source", "primary");
  expect(await page.evaluate((key) => localStorage.getItem(key), pending)).toBeNull();
  expect(await page.evaluate((key) => localStorage.getItem(key), primary)).toBe(recovered);

  const future = JSON.stringify({
    schemaVersion: 99,
    contentVersion: "future-content",
    bestResults: { future_level: { checks: 1 } },
  });
  await page.evaluate(
    ({ primary, backup, future }) => {
      localStorage.setItem(primary, future);
      localStorage.removeItem(backup);
    },
    { primary, backup, future },
  );
  await page.reload();
  await expect(page.locator("#gameplay-root")).toHaveAttribute(
    "data-progress-write-policy",
    "preserve_existing",
  );
  await completeGameplayWithAccessibleMove(page);
  expect(await page.evaluate((key) => localStorage.getItem(key), primary)).toBe(future);
});

test("reset clears completed progress and every owned document before reload", async ({ page }) => {
  await page.goto("/gameplay.html");
  await completeGameplayWithAccessibleMove(page);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("sortoria.fixture.progress.primary")))
    .not.toBeNull();

  await page.goto("/navigation.html");
  await page.evaluate(() => localStorage.setItem("third.party", "keep"));
  await page.getByTestId("request-reset").click();
  await page.getByTestId("confirm-modal").click();
  await expect(page.locator("#navigation-root")).toHaveAttribute("data-reset-confirmed", "true");
  expect(
    await page.evaluate(() => ({
      owned: ["primary", "backup", "pending", "quarantine"].map((suffix) =>
        localStorage.getItem(`sortoria.fixture.progress.${suffix}`),
      ),
      unrelated: localStorage.getItem("third.party"),
    })),
  ).toEqual({ owned: [null, null, null, null], unrelated: "keep" });

  await page.goto("/gameplay.html");
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-progress-best", "{}");
  await expect(page.locator("#gameplay-root")).toHaveAttribute("data-progress-source", "memory");
});

test("keyboard move flow completes a level without drag, color or sound", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/gameplay.html?fontScale=2");
  const apple = page.getByRole("button", { name: /Apple\. Cards\. Activate to move/u });
  await apple.focus();
  await page.keyboard.press("Enter");
  const move = page.getByTestId("accessible-move");
  await expect(move).toHaveAttribute("role", "dialog");
  await expect(move.getByRole("heading", { name: "Move Apple" })).toBeFocused();
  await expectMinimumInteractiveTargets(page);
  await move.getByRole("button", { name: "Food", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: /Apple\. Food\. Activate to move/u }),
  ).toBeFocused();
  await expect(page.getByTestId("move-announcement")).toHaveText("Apple moved to Food.");

  const stone = page.getByRole("button", { name: /Stone\. Cards\. Activate to move/u });
  await stone.focus();
  await page.keyboard.press("Enter");
  await expect(move.getByRole("heading", { name: "Move Stone" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(stone).toBeFocused();
  await page.keyboard.press("Enter");
  await move.getByRole("button", { name: "Not food", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("move-announcement")).toHaveText("Stone moved to Not food.");
  await expect(page.getByTestId("gameplay-status")).toHaveText("Ready to check.");

  await expectMinimumInteractiveTargets(page);
  expect(
    await page.getByTestId("tabletop").evaluate((table) => table.getBoundingClientRect().width),
  ).toBeGreaterThanOrEqual(320);
  await page.getByTestId("check-session").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("gameplay-result")).toBeVisible();
  await expect(move).toBeHidden();
  await expect(page.locator('[data-card-id="apple"]')).not.toHaveAttribute(
    "aria-label",
    /Activate to move/u,
  );
  await expect(page.locator('[data-card-id="apple"]')).not.toHaveAttribute(
    "aria-haspopup",
    "dialog",
  );
});

test("background closes accessible move UI and restores stable card focus", async ({ page }) => {
  await page.goto("/gameplay.html");
  const apple = page.locator('[data-card-id="apple"]');
  await apple.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("accessible-move")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByTestId("accessible-move")).toBeHidden();
  await expect(apple).toBeFocused();
});

test("accessible move copy and layout survive the pseudolocale", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/gameplay.html?fontScale=2&pseudo=1");
  const apple = page.locator('[data-card-id="apple"]');
  await expect(apple).toHaveAttribute("aria-label", /⟦!!/u);
  await apple.focus();
  await page.keyboard.press("Enter");
  const move = page.getByTestId("accessible-move");
  await expect(move.getByRole("heading")).toContainText("⟦!!");
  const destination = move.locator('[data-destination-id="food"]');
  await expect(destination).toContainText("⟦!!");
  await expectMinimumInteractiveTargets(page);
  await destination.click();
  await expect(page.getByTestId("move-announcement")).toContainText("⟦!!");
  await expect(apple).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("gameplay and modal navigation pass automated accessibility scans", async ({ page }) => {
  await page.goto("/gameplay.html");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: /Apple\. Cards\. Activate to move/u }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/navigation.html?fontScale=2");
  await page.getByTestId("open-settings").click();
  await expectMinimumInteractiveTargets(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

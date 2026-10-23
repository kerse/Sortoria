import { expect, type Page, test } from "@playwright/test";

async function visibleCards(page: Page) {
  return page.locator("[data-card-id]").evaluateAll((cards) =>
    cards.flatMap((card) => {
      const rect = card.getBoundingClientRect();
      const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      return document.elementFromPoint(point.x, point.y)?.closest("[data-card-id]") === card
        ? [{ ...point, id: (card as HTMLElement).dataset.cardId ?? "" }]
        : [];
    }),
  );
}

test("touch picks up immediately, holds quietly and puts back without a move or click", async ({
  browser,
}) => {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  try {
    await page.clock.install();
    await page.goto("/renderer.html");
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    const card = (await visibleCards(page)).at(-1);
    if (!card) throw new Error("Missing touch card");
    const original = page.locator(`[data-card-id="${card.id}"]`);
    const before = await original.boundingBox();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: card.x, y: card.y, id: 1 }],
    });
    const layer = page.locator(`[data-drag-layer-for="${card.id}"]`);
    await expect(layer).toHaveAttribute("data-motion-phase", "held");
    expect(await page.evaluate(() => window.rendererFixture.dragEvents.map((e) => e.type))).toEqual(
      ["drag_started"],
    );
    await page.clock.runFor(1200);
    expect(
      await layer.evaluate((el) =>
        Number((el as HTMLElement).style.getPropertyValue("--drag-height")),
      ),
    ).toBe(1);
    expect(await page.evaluate(() => window.rendererFixture.dragEvents.length)).toBe(1);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.clock.runFor(150);
    await expect(layer).toHaveCount(0);
    expect(await original.boundingBox()).toEqual(before);
    expect(await page.evaluate(() => window.rendererFixture.drops)).toEqual([]);
    expect(await page.evaluate(() => window.rendererFixture.controllerActive)).toBe(false);
    await expect(page.locator(".table-drag-shadow")).toHaveCount(0);

    await page.goto("/gameplay.html");
    const apple = page.locator('[data-card-id="apple"]');
    await apple.tap();
    await page.clock.runFor(150);
    await expect(page.locator('[data-destination-id="food"]')).not.toBeVisible();
    await apple.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-destination-id="food"]')).toBeVisible();
  } finally {
    await context.close();
  }
});

test("a touch drop stays above an older focused card in the pile", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/renderer.html?inertia=0");
  const cards = await visibleCards(page);
  const lower = cards.at(-1);
  const upper = cards.at(-2);
  if (!lower || !upper) throw new Error("Missing pile cards");
  await page.locator(`[data-card-id="${lower.id}"]`).focus();
  await page.evaluate(
    ({ lower, upper }) => {
      for (const [type, point] of [
        ["pointerdown", upper],
        ["pointermove", lower],
        ["pointerup", lower],
      ] as const) {
        (document.elementFromPoint(point.x, point.y) ?? document).dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            button: type === "pointerdown" ? 0 : -1,
            clientX: point.x,
            clientY: point.y,
          }),
        );
      }
    },
    { lower, upper },
  );
  await expect.poll(() => page.evaluate(() => window.rendererFixture.drops.length)).toBe(1);
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  expect(
    await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-card-id]")?.dataset.cardId,
      lower,
    ),
  ).toBe(upper.id);
  await page.evaluate(() => window.rendererFixture.update());
  expect(
    await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-card-id]")?.dataset.cardId,
      lower,
    ),
  ).toBe(upper.id);
});

test("committing a throw never drops the next card held by the same mouse pointer", async ({
  page,
}) => {
  await page.goto("/renderer.html?inertia=0&landingHold=0&correctionDuration=0");
  const cards = await visibleCards(page);
  const first = cards.at(-1);
  const second = cards.at(-2);
  if (!first || !second) throw new Error("Missing exposed cards");
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await page.mouse.move(first.x, first.y - 30);
  await page.mouse.up();
  await page.mouse.move(second.x, second.y);
  await page.mouse.down();
  await page.mouse.move(second.x, second.y - 20);
  await expect.poll(() => page.evaluate(() => window.rendererFixture.drops.length)).toBe(1);
  await page.mouse.move(second.x, second.y - 45);
  await expect(page.locator(`[data-drag-layer-for="${second.id}"]`)).toHaveAttribute(
    "data-motion-phase",
    "held",
  );
  expect(
    await page.evaluate(() =>
      window.rendererFixture.dragEvents.filter((e) => e.type === "drag_cancelled"),
    ),
  ).toEqual([]);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.rendererFixture.drops.length)).toBe(2);
  await expect(page.locator(".table-drag-shadow")).toHaveCount(0);
});

test("trusted two-finger input survives a neighbour's commit and keeps pointer capture", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  try {
    await page.goto("/renderer.html?inertia=0&landingHold=0&correctionDuration=0");
    const cards = await visibleCards(page);
    const first = cards.at(-1);
    const second = cards.at(-2);
    if (!first || !second) throw new Error("Missing exposed touch cards");
    const cdp = await context.newCDPSession(page);
    let a = { x: first.x, y: first.y, id: 10 };
    let b = { x: second.x, y: second.y, id: 11 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a, b] });
    a = { ...a, y: a.y - 30 };
    b = { ...b, y: b.y - 20 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [a, b] });
    await expect(page.locator('[data-motion-phase="held"]')).toHaveCount(2);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [a] });
    await expect.poll(() => page.evaluate(() => window.rendererFixture.drops.length)).toBe(1);
    b = { ...b, y: b.y - 30 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [b] });
    await expect(page.locator(`[data-drag-layer-for="${second.id}"]`)).toHaveAttribute(
      "data-motion-phase",
      "held",
    );
    // Chromium assigns IDs 2 and 3 to the first two touch pointers in this page.
    expect(
      await page
        .locator(`[data-card-id="${second.id}"]`)
        .evaluate((card) => card.hasPointerCapture(3)),
    ).toBe(true);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [b] });
    await expect.poll(() => page.evaluate(() => window.rendererFixture.drops.length)).toBe(2);
    expect(
      await page.evaluate(() =>
        window.rendererFixture.dragEvents.filter((e) => e.type === "drag_cancelled"),
      ),
    ).toEqual([]);
  } finally {
    await context.close();
  }
});

for (const phase of ["flight", "slide", "hold", "correction", "pending"] as const) {
  test(`regrabs during ${phase} preserve the visible pose and invalidate the previous drop`, async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto(
      `/renderer.html?inertia=${phase === "slide" ? 1 : 0}&landingHold=300&correctionDuration=300&slowDropMs=${phase === "pending" ? 1000 : 0}`,
    );
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    const cards = await visibleCards(page);
    const card = cards.at(-1);
    if (!card) throw new Error("Missing regrab card");
    const edge = phase === "hold" || phase === "correction";
    const release = edge ? { x: 4, y: 100 } : { x: card.x - 40, y: card.y };
    await page.evaluate(
      ({ card, release }) => {
        const send = (type: string, x: number, y: number, time: number) => {
          const event = new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 90,
            pointerType: "touch",
            isPrimary: true,
            button: type === "pointerdown" ? 0 : -1,
            clientX: x,
            clientY: y,
          });
          Object.defineProperty(event, "timeStamp", { value: time });
          (document.elementFromPoint(x, y) ?? document).dispatchEvent(event);
        };
        send("pointerdown", card.x, card.y, 1000);
        send("pointermove", release.x, release.y, 1050);
      },
      { card, release },
    );
    await page.clock.runFor(100);
    await page.evaluate(
      ({ release }) => {
        const event = new PointerEvent("pointerup", {
          bubbles: true,
          cancelable: true,
          pointerId: 90,
          pointerType: "touch",
          isPrimary: true,
          button: -1,
          clientX: release.x,
          clientY: release.y,
        });
        Object.defineProperty(event, "timeStamp", { value: 1080 });
        (document.elementFromPoint(release.x, release.y) ?? document).dispatchEvent(event);
      },
      { release },
    );
    await page.clock.runFor(
      phase === "flight" ? 32 : phase === "slide" ? 240 : phase === "correction" ? 520 : 220,
    );
    const layer = page.locator(`[data-drag-layer-for="${card.id}"]`);
    if (phase !== "pending") await expect(layer).toHaveAttribute("data-motion-phase", phase);
    const pose = await layer.evaluate((element) => {
      const before = element.getBoundingClientRect();
      const x = before.x + before.width / 2 + 10;
      const y = before.y + before.height / 2;
      element.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          pointerId: 91,
          pointerType: "touch",
          isPrimary: true,
          button: 0,
          clientX: x,
          clientY: y,
        }),
      );
      const after = element.getBoundingClientRect();
      return {
        dx: after.x - before.x,
        dy: after.y - before.y,
        dw: after.width - before.width,
        x,
        y,
      };
    });
    expect(Math.abs(pose.dx)).toBeLessThan(0.01);
    expect(Math.abs(pose.dy)).toBeLessThan(0.01);
    expect(Math.abs(pose.dw)).toBeLessThan(0.01);
    await expect(layer).toHaveAttribute("data-motion-phase", "held");
    // Let every old animation, correction and delayed handler reach its former deadline.
    await page.clock.runFor(1600);
    expect(await page.evaluate(() => window.rendererFixture.drops)).toEqual([]);
    await expect(layer).toHaveAttribute("data-motion-phase", "held");
    await page.evaluate(
      ({ pose }) => {
        for (const type of ["pointermove", "pointerup"])
          document.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerId: 91,
              pointerType: "touch",
              isPrimary: true,
              button: -1,
              clientX: pose.x + 24,
              clientY: pose.y + 20,
            }),
          );
      },
      { pose },
    );
    await page.clock.runFor(2600);
    await expect(layer).toHaveCount(0);
    expect(await page.evaluate(() => window.rendererFixture.drops.map((d) => d.cardId))).toEqual([
      card.id,
    ]);
    await expect(page.locator(".table-drag-shadow")).toHaveCount(0);
  });
}

test("long drags suppress the generated click but preserve subsequent taps", async ({ page }) => {
  await page.goto("/gameplay.html");
  const card = page.locator('[data-card-id="apple"]');
  const bounds = await card.boundingBox();
  if (!bounds) throw new Error("Missing gameplay card");
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(100, 120);
  // E2E-01 gesture timing: hold longer than the former 700 ms click suppression bug.
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(page.locator('[data-destination-id="food"]')).not.toBeVisible();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  // E2E-01 gesture timing: a fresh tap after the post-release suppression window.
  await page.waitForTimeout(710);
  await card.click();
  await expect(page.locator('[data-destination-id="food"]')).toBeVisible();
});

test("a held card blocks a second finger from grabbing an obscured card underneath", async ({
  page,
}) => {
  await page.goto("/renderer.html?inertia=0");
  const card = (await visibleCards(page)).at(-1);
  if (!card) throw new Error("Missing held-card fixture");
  await page.mouse.move(card.x, card.y);
  await page.mouse.down();
  await page.mouse.move(card.x + 15, card.y);
  const layer = page.locator(`[data-drag-layer-for="${card.id}"]`);
  await expect(layer).toHaveCount(1);
  await layer.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    document
      .elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
      ?.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          pointerId: 98,
          pointerType: "touch",
          isPrimary: false,
          button: 0,
          clientX: bounds.x + bounds.width / 2,
          clientY: bounds.y + bounds.height / 2,
        }),
      );
    document.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerId: 98,
        pointerType: "touch",
        isPrimary: false,
        button: -1,
        clientX: bounds.x + 100,
        clientY: bounds.y,
      }),
    );
    document.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 98 }));
  });
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
});

test("500 rapid alternating moves leave no stale layers, ownership or duplicated commits", async ({
  page,
}) => {
  test.setTimeout(60_000);
  // Reduced motion isolates input/commit throughput; the phase tests cover moving-card interruption.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/renderer.html");
  const result = await page.evaluate(async () => {
    const id = "fixture_card_17";
    for (let index = 0; index < 500; index++) {
      const card = document.querySelector<HTMLElement>(`[data-card-id="${id}"]`);
      const surface = document.querySelector<HTMLElement>(
        `[data-cards-for="${index % 2 ? "food" : "not_food"}"]`,
      );
      if (!card || !surface) throw new Error("Missing stress geometry");
      const start = card.getBoundingClientRect();
      const destination = surface.getBoundingClientRect();
      const pointerId = 100 + (index % 2);
      const send = (type: string, x: number, y: number) =>
        (document.elementFromPoint(x, y) ?? document).dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId,
            pointerType: "touch",
            isPrimary: index % 2 === 0,
            button: type === "pointerdown" ? 0 : -1,
            clientX: x,
            clientY: y,
          }),
        );
      send("pointerdown", start.x + start.width / 2, start.y + start.height / 2);
      send(
        "pointermove",
        destination.x + destination.width / 2,
        destination.y + destination.height / 2,
      );
      send(
        "pointerup",
        destination.x + destination.width / 2,
        destination.y + destination.height / 2,
      );
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (window.rendererFixture.drops.length !== index + 1)
        throw new Error(`Lost or duplicated move ${index}`);
    }
    return {
      drops: window.rendererFixture.drops.length,
      active: window.rendererFixture.controllerActive,
      stale: document.querySelectorAll("[data-drag-layer-for], .table-drag-shadow, [data-dragging]")
        .length,
      cancelled: window.rendererFixture.dragEvents.filter(
        (event) => event.type === "drag_cancelled",
      ).length,
    };
  });
  expect(result).toEqual({ drops: 500, active: false, stale: 0, cancelled: 0 });
});

import { expect, test } from "@playwright/test";

const topCard = '[data-card-id="fixture_card_1"]';

test("PNG silhouette preserves holes, click-through, aspect ratio and keyboard access", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/renderer.html?cutout=1&inertia=0");
  const card = page.locator(topCard);
  await expect(card).toHaveAttribute("data-image-ready", "cutout");
  const geometry = await card.evaluate((element) => {
    const r = element.getBoundingClientRect();
    const cardAt = (x: number, y: number) =>
      document
        .elementFromPoint(r.left + r.width * x, r.top + r.height * y)
        ?.closest<HTMLElement>("[data-card-id]")?.dataset.cardId;
    return {
      ratio: r.width / r.height,
      opaque: cardAt(0.5, 0.25),
      hole: cardAt(0.5, 0.5),
      center: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      filter: getComputedStyle(element).filter,
      background: getComputedStyle(element).backgroundColor,
    };
  });
  expect(geometry.ratio).toBeCloseTo(4 / 3, 1);
  expect(geometry.opaque).toBe("fixture_card_1");
  expect(geometry.hole).toBe("fixture_card_0");
  expect(geometry.filter).toContain("drop-shadow");
  expect(geometry.background).toBe("rgba(0, 0, 0, 0)");
  await page.screenshot({ path: "test-results/cutout-preview.png" });
  await card.focus();
  await expect(card).toBeFocused();
  await expect(card).toHaveAttribute("aria-label", /fixture/);
  await page.mouse.move(geometry.center.x, geometry.center.y);
  await page.mouse.down();
  await page.mouse.move(geometry.center.x + 25, geometry.center.y, { steps: 3 });
  await expect(page.locator('[data-drag-layer-for="fixture_card_0"]')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator("[data-drag-layer-for]")).toHaveCount(0);
  expect(await page.evaluate(() => window.rendererFixture.drops.at(-1)?.cardId)).toBe(
    "fixture_card_0",
  );
});

test("silhouette survives drag cloning and can be regrabbed through its opaque image", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/renderer.html?cutout=1&boundary=bounce");
  const card = page.locator(topCard);
  await expect(card).toHaveAttribute("data-image-ready", "cutout");
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  const box = await card.boundingBox();
  if (!box) throw new Error("Missing cutout");
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + 30, box.y + box.height * 0.25, { steps: 3 });
  const layer = page.locator('[data-drag-layer-for="fixture_card_1"]');
  await expect(layer).toHaveAttribute("data-image-ready", "cutout");
  await expect(page.locator('.table-drag-shadow[data-silhouette="true"] img')).toHaveCount(1);
  await page.mouse.up();
  await page.clock.runFor(32);
  const point = await layer.evaluate((element) => {
    const image = element.querySelector("img");
    if (!image) throw new Error("Missing cutout image");
    // DOMMatrix maps a local opaque point correctly even after the bounce has rotated the layer.
    const style = getComputedStyle(element);
    const matrix = new DOMMatrix(style.transform);
    const width = (element as HTMLElement).offsetWidth;
    const height = (element as HTMLElement).offsetHeight;
    const local = new DOMPoint(0, -height * 0.25).matrixTransform(matrix);
    return {
      x: parseFloat(style.left) + width / 2 + local.x,
      y: parseFloat(style.top) + height / 2 + local.y,
    };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await expect(layer).toHaveAttribute("data-motion-phase", "held");
  await page.mouse.up();
  await page.clock.runFor(2500);
  await expect(layer).toHaveCount(0);
  expect(await page.evaluate(() => window.rendererFixture.drops.length)).toBe(1);
});

test("unreadable images keep accessible text cards usable", async ({ page }) => {
  await page.goto("/renderer.html?cutout=1&imageError=1");
  const card = page.locator(topCard);
  await expect(card).toHaveAttribute("data-image-state", "error");
  await expect(card.locator(".table-card__label")).toBeVisible();
  await expect(card).not.toHaveAttribute("data-image-ready", "cutout");
});

test("an image decoded during a drag waits until release to change the card shape", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let releaseImage = () => {};
  const released = new Promise<void>((resolve) => {
    releaseImage = resolve;
  });
  let delivered = false;
  await page.route("**/delayed-cutout.png", async (route) => {
    await released;
    await route.fulfill({
      path: "apps/sortoria/src/features/table/renderer-fixture/assets/alpha-leaf.png",
      contentType: "image/png",
    });
    delivered = true;
  });
  await page.goto("/renderer.html?cutout=1&imageSlow=1&inertia=0", {
    waitUntil: "domcontentloaded",
  });
  const card = page.locator(topCard);
  await expect(card).toHaveAttribute("data-image-state", "loading");
  const box = await card.boundingBox();
  if (!box) throw new Error("Missing fallback card");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 25, box.y + box.height / 2, { steps: 3 });
  const layer = page.locator('[data-drag-layer-for="fixture_card_1"]');
  await expect(layer).toHaveCount(1);
  releaseImage();
  await expect.poll(() => delivered).toBe(true);
  await expect(card).not.toHaveAttribute("data-image-ready", "cutout");
  await expect(layer.locator("img")).toHaveCount(0);
  await page.mouse.up();
  await expect(layer).toHaveCount(0);
  await expect(card).toHaveAttribute("data-image-ready", "cutout");
  await expect(card).not.toHaveAttribute("data-shape-locked", "true");
});

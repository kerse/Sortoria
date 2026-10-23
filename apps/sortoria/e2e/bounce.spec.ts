import { expect, test } from "@playwright/test";

test("bounce throws reflect at the world boundary and finish a drop", async ({ page }) => {
  await page.clock.install();
  await page.goto("/renderer.html?boundary=bounce");
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  const id = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-card-id]"));
    const card = cards.findLast((element) => {
      const r = element.getBoundingClientRect();
      return (
        document
          .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          ?.closest("[data-card-id]") === element
      );
    });
    if (!card) throw new Error("Missing visible card");
    const r = card.getBoundingClientRect();
    const world = (document.querySelector(".tabletop") ?? document.body).getBoundingClientRect();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const releaseX = Math.min(innerWidth, world.right) - r.width / 2 - 20;
    for (const [type, px, time] of [
      ["pointerdown", x, 1000],
      ["pointermove", releaseX, 1050],
      ["pointerup", releaseX, 1051],
    ] as const) {
      const event = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 83,
        pointerType: "touch",
        button: type === "pointerdown" ? 0 : -1,
        clientX: px,
        clientY: y,
      });
      Object.defineProperty(event, "timeStamp", { value: time });
      (type === "pointerdown" ? card : document).dispatchEvent(event);
    }
    return card.dataset.cardId ?? "";
  });
  const layer = page.locator(`[data-drag-layer-for="${id}"]`);
  const centers: number[] = [];
  for (let i = 0; i < 12; i += 1) {
    await page.clock.runFor(16);
    const pose = await layer.evaluate((element) => {
      const r = element.getBoundingClientRect();
      const w = (document.querySelector(".tabletop") ?? document.body).getBoundingClientRect();
      return {
        x: r.x + r.width / 2,
        left: r.left,
        right: r.right,
        wall: Math.min(innerWidth, w.right),
      };
    });
    expect(pose.right).toBeLessThanOrEqual(pose.wall + 1);
    centers.push(pose.x);
  }
  expect(centers.some((x, i) => i > 0 && x < (centers[i - 1] ?? x) - 0.1)).toBe(true);
  await page.clock.runFor(2500);
  await expect(layer).toHaveCount(0);
  expect(await page.evaluate(() => window.rendererFixture.drops.length)).toBe(1);
});

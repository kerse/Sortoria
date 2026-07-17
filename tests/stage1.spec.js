import { expect, test } from "@playwright/test";

for (const width of [360, 390, 430]) {
  test(`stage 1 has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");

    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));

    expect(dimensions.scrollWidth).toBe(dimensions.clientWidth);
    await expect(page.locator(".screen-view")).toHaveCount(1);

    const undersizedTargets = await page.locator("button:visible, a:visible").evaluateAll((elements) =>
      elements.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width < 44 || rect.height < 44;
      }).length,
    );
    expect(undersizedTargets).toBe(0);
  });
}

test("UI Back and browser Back follow the route history", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.getByRole("heading", { name: "Choose a table" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sort the world." })).toBeVisible();
});

test("leaving a result does not reopen it on browser Back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
  await page.evaluate(async () => {
    const { navigate, SCREENS } = await import("/js/app.js");
    navigate(SCREENS.RESULT);
  });
  await page.getByRole("button", { name: "Back to levels" }).click();
  await expect(page.getByRole("heading", { name: "Choose a table" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sort the world." })).toBeVisible();
});

test("Home returns to the existing start entry", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start sorting" }).click();
  await page.locator("[data-level-id='edible_or_not']").click();
  await page.getByRole("link", { name: "Sortwise home" }).click();

  await expect(page.getByRole("heading", { name: "Sort the world." })).toBeVisible();
  expect(await page.evaluate(() => history.state.trail)).toEqual(["start"]);
});

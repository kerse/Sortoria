import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { getLevelById, getShuffledCards, LEVELS, validateLevels } from "../js/levels.js";

const expectedShape = [
  ["edible_or_not", 2, 8],
  ["animals_by_class", 4, 16],
  ["countries_by_continent", 4, 16],
  ["world_war_ii_sides", 3, 12],
  ["cities_by_country", 4, 12],
  ["mythological_figures", 4, 16],
  ["rulers_by_fate", 4, 16],
  ["living_status", 3, 9],
];

test("contains the recommended eight levels in playtest order", () => {
  expect(LEVELS.map((level) => [level.id, level.categories.length, level.cards.length])).toEqual(expectedShape);
  expect(LEVELS.map((level) => level.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(validateLevels(LEVELS)).toBe(true);
});

test("task-bank categories, cards, and assignments have an exact content signature", () => {
  const canonical = LEVELS.map(({ id, order, title, type, difficulty, categories, cards }) => ({
    id,
    order,
    title,
    type,
    difficulty,
    categories: categories.map(({ id: categoryId, title: categoryTitle }) => ({ id: categoryId, title: categoryTitle })),
    cards: cards.map(({ id: cardId, title: cardTitle, correctCategoryId }) => ({ id: cardId, title: cardTitle, correctCategoryId })),
  }));
  const signature = createHash("sha256").update(JSON.stringify(canonical)).digest("hex");

  expect(signature).toBe("a30ed4e1e8f0525bf4f9f7308e6f19a4815780f869b7780257a3eb6be9e584d6");
});

test("all ids, category references, explanations, and visual metadata are valid", () => {
  const snakeCase = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;

  for (const level of LEVELS) {
    expect(level.id).toMatch(snakeCase);
    const categoryIds = new Set(level.categories.map((category) => category.id));
    expect(categoryIds.size).toBe(level.categories.length);

    for (const item of level.cards) {
      expect(item.id).toMatch(snakeCase);
      expect(categoryIds.has(item.correctCategoryId)).toBe(true);
      expect(item.explanation.length).toBeGreaterThan(0);
      expect(["rectangle", "flag", "portrait", "circle", "cutout"]).toContain(item.shape);
      if (item.image) {
        expect(["sprite", "file"]).toContain(item.image.kind);
        expect(item.image.src).toMatch(/^\.\/assets\//);
        if (item.image.kind === "sprite") expect(item.image.spriteIndex).toBeGreaterThanOrEqual(0);
      }
    }
  }
});

test("Fisher–Yates returns card copies without mutating source data", () => {
  const level = getLevelById("edible_or_not");
  const sourceOrder = level.cards.map((item) => item.id);
  const shuffled = getShuffledCards(level, () => 0);

  expect(shuffled.map((item) => item.id)).not.toEqual(sourceOrder);
  expect(level.cards.map((item) => item.id)).toEqual(sourceOrder);
  expect(shuffled).not.toBe(level.cards);
  expect(shuffled[0]).not.toBe(level.cards[0]);
  expect(Object.isFrozen(level.cards)).toBe(true);
});

test("validator rejects missing categories and invalid references", () => {
  const invalid = structuredClone(LEVELS);
  invalid[0].cards[0].correctCategoryId = "missing_category";
  expect(() => validateLevels(invalid)).toThrow(/missing category/);
});

test("validator rejects malformed schema and content invariants", async () => {
  const cases = [
    ["invalid type", (levels) => { levels[0].type = "unknown_sort"; }, /invalid type/],
    ["three-sentence explanation", (levels) => { levels[0].cards[0].explanation = "One. Two. Three."; }, /1–2 sentences/],
    ["extra answer field", (levels) => { levels[0].cards[0].correctCategoryIds = ["food"]; }, /contain exactly/],
    ["duplicate level id", (levels) => { levels[1].id = levels[0].id; }, /duplicate level id/],
    ["duplicate order", (levels) => { levels[1].order = levels[0].order; }, /duplicate order/],
    ["non-contiguous order", (levels) => { levels[7].order = 9; }, /contiguous/],
    ["bad category id", (levels) => { levels[0].categories[0].id = "Not Snake"; }, /snake_case/],
    ["empty category", (levels) => {
      for (const item of levels[0].cards) {
        if (item.correctCategoryId === "food") item.correctCategoryId = "not_food";
      }
    }, /has no cards/],
    ["invalid image data", (levels) => { levels[0].cards[0].image = "apple.png"; }, /image must be an object/],
    ["wrong pack", (levels) => { levels[0].packId = "other_pack"; }, /unexpected packId/],
    ["missing required field", (levels) => { delete levels[0].subtitle; }, /contain exactly/],
  ];

  for (const [name, mutate, expectedError] of cases) {
    await test.step(name, () => {
      const invalid = structuredClone(LEVELS);
      mutate(invalid);
      expect(() => validateLevels(invalid)).toThrow(expectedError);
    });
  }
});

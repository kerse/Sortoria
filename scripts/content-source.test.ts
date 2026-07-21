import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateContent } from "../packages/game-content/src/index.js";
import { loadContentSource } from "./content-source.mjs";

const packageRoot = fileURLToPath(new URL("../packages/game-content", import.meta.url));

describe("production content source", () => {
  it("assembles exactly one migrated level with no prototype assets", async () => {
    const { bundle } = await loadContentSource(packageRoot);
    const result = validateContent(bundle);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.shipped.manifest.packs).toHaveLength(1);
    expect(result.bundle.shipped.levels).toHaveLength(1);
    expect(result.bundle.shipped.levels[0]?.id).toBe("edible_or_not");
    expect(result.bundle.shipped.manifest.assets).toEqual([]);
    expect(result.bundle.editorial.assetRights).toEqual([]);
    expect(
      result.bundle.editorial.levels[0]?.claims.every(
        ({ review }) =>
          review.factChecker === "Кирилл" &&
          review.approver === "Кирилл, повелитель приложения" &&
          review.approvedAt === "2026-07-20T20:49:36+02:00",
      ),
    ).toBe(true);
    expect(result.checksum).toBe(
      "5016315da840db712abed3a660d2eee716f44fa50c1d67a68e85d59e99e2c198",
    );
  });

  it("preserves the reviewed prototype fields and unique answer per card", async () => {
    const { bundle } = await loadContentSource(packageRoot);
    const result = validateContent(bundle);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const level = result.bundle.shipped.levels[0];
    const strings = result.bundle.shipped.locales.en;
    if (!level || !strings) throw new Error("Missing migrated English level");
    expect({
      id: level.id,
      packId: level.packId,
      order: level.order,
      title: strings[level.titleKey],
      subtitle: level.subtitleKey ? strings[level.subtitleKey] : undefined,
      difficulty: level.difficulty,
      categories: level.categories.map((category) => ({
        id: category.id,
        title: strings[category.titleKey],
      })),
      cards: level.cards.map((card) => ({
        id: card.id,
        title: strings[card.titleKey],
        shortTitle: card.shortTitleKey ? strings[card.shortTitleKey] : undefined,
        correctCategoryId: card.correctCategoryId,
        explanation: strings[card.explanationKey],
        image: null,
        shape: "rectangle",
      })),
      completionText: strings[level.completionKey],
    }).toEqual({
      id: "edible_or_not",
      packId: "first_playtest",
      order: 0,
      title: "Can Be Eaten / Cannot Be Eaten",
      subtitle: "Sort everyday things into food and not food.",
      difficulty: 1,
      categories: [
        { id: "food", title: "Food" },
        { id: "not_food", title: "Not food" },
      ],
      cards: [
        {
          id: "apple",
          title: "Apple",
          shortTitle: "Apple",
          correctCategoryId: "food",
          explanation: "An apple is an edible fruit.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "bread",
          title: "Bread",
          shortTitle: "Bread",
          correctCategoryId: "food",
          explanation: "Bread is prepared as food.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "cheese",
          title: "Cheese",
          shortTitle: "Cheese",
          correctCategoryId: "food",
          explanation: "Cheese is a food made from milk.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "rice",
          title: "Rice",
          shortTitle: "Rice",
          correctCategoryId: "food",
          explanation: "Rice is an edible cereal grain.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "stone",
          title: "Stone",
          shortTitle: "Stone",
          correctCategoryId: "not_food",
          explanation: "A stone is a mineral object, not food.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "candle",
          title: "Candle",
          shortTitle: "Candle",
          correctCategoryId: "not_food",
          explanation: "A candle is made to provide light, not to be eaten.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "book",
          title: "Book",
          shortTitle: "Book",
          correctCategoryId: "not_food",
          explanation: "A book is an object for reading, not food.",
          image: null,
          shape: "rectangle",
        },
        {
          id: "shoe",
          title: "Shoe",
          shortTitle: "Shoe",
          correctCategoryId: "not_food",
          explanation: "A shoe is worn on a foot, not eaten.",
          image: null,
          shape: "rectangle",
        },
      ],
      completionText: "Food nourishes us; the other objects have different jobs.",
    });
    expect(new Set(level.cards.map((card) => card.id)).size).toBe(level.cards.length);
    expect(level.cards.every((card) => typeof card.correctCategoryId === "string")).toBe(true);
  });
});

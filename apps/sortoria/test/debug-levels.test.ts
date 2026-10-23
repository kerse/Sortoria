import { describe, expect, it } from "vitest";
import { contentManifestSchema, levelDefinitionSchema } from "@sortoria/game-content";
import {
  DEBUG_LEVELS,
  DEBUG_MANIFEST,
  DEBUG_RULERS,
  DEBUG_STRINGS,
} from "../src/app/debug-levels/catalog.js";

const expectedTargets: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  debug_rulers_eras: {
    debug_ancient_world: ["debug_cleopatra", "debug_caesar"],
    debug_modern_era: ["debug_napoleon", "debug_catherine", "debug_peter", "debug_elizabeth"],
  },
  debug_rulers_regions: {
    debug_russia: ["debug_peter", "debug_catherine"],
    debug_western_europe: ["debug_napoleon", "debug_elizabeth"],
  },
  debug_rulers_people: {
    debug_men: ["debug_caesar", "debug_napoleon", "debug_peter"],
    debug_women: ["debug_cleopatra", "debug_catherine", "debug_elizabeth"],
  },
};

describe("debug ruler levels", () => {
  it("conforms to the content schemas and keeps all strings in the debug namespace", () => {
    expect(contentManifestSchema.safeParse(DEBUG_MANIFEST).success).toBe(true);
    for (const level of DEBUG_LEVELS)
      expect(levelDefinitionSchema.safeParse(level).success, level.id).toBe(true);

    for (const level of DEBUG_LEVELS) {
      const keys = [
        level.titleKey,
        level.subtitleKey,
        level.completionKey,
        ...level.categories.map(({ titleKey }) => titleKey),
        ...level.cards.flatMap(({ titleKey, explanationKey, accessibilityKey, visual }) => [
          titleKey,
          explanationKey,
          accessibilityKey,
          visual?.altKey,
        ]),
      ];
      for (const key of keys) {
        expect(key?.startsWith("debug.")).toBe(true);
        expect(DEBUG_STRINGS[key ?? ""]).toBeTruthy();
      }
    }

    const manifestAssetIds = new Set(DEBUG_MANIFEST.assets.map(({ id }) => id));
    expect(DEBUG_MANIFEST.packs).toHaveLength(1);
    expect(DEBUG_MANIFEST.packs[0]?.levelIds).toEqual(DEBUG_LEVELS.map(({ id }) => id));
    for (const level of DEBUG_LEVELS)
      for (const card of level.cards)
        expect(manifestAssetIds.has(card.visual?.assetId ?? "")).toBe(true);
  });

  it("has exactly the requested ruler roster and category targets", () => {
    expect(DEBUG_RULERS.map(({ id }) => id)).toEqual([
      "cleopatra",
      "caesar",
      "napoleon",
      "catherine",
      "peter",
      "elizabeth",
    ]);
    expect(
      DEBUG_RULERS.every(({ name, subtitle, explanation }) => name && subtitle && explanation),
    ).toBe(true);

    for (const level of DEBUG_LEVELS) {
      expect(level.cards).toHaveLength(level.id === "debug_rulers_regions" ? 4 : 6);
      const targetCards = Object.fromEntries(
        level.categories.map((category) => [
          category.id,
          level.cards
            .filter(({ correctCategoryId }) => correctCategoryId === category.id)
            .map(({ id }) => id),
        ]),
      );
      expect(targetCards).toEqual(expectedTargets[level.id]);
      expect(level.cards.every(({ visual }) => visual?.shape === "cutout")).toBe(true);
    }
  });
});

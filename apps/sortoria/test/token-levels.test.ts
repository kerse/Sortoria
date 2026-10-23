import { contentManifestSchema, levelDefinitionSchema } from "@sortoria/game-content";
import { describe, expect, it } from "vitest";
import {
  TOKEN_ART,
  TOKEN_ASSETS,
  TOKEN_LEVELS,
  TOKEN_MANIFEST,
  TOKEN_STRINGS,
} from "../src/app/debug-levels/token-catalog.js";

const expectedCounts: Readonly<Record<string, number>> = {
  debug_tokens_colors: 36,
  debug_tokens_three_colors: 42,
  debug_letters_sounds: 31,
  debug_letters_alphabet: 33,
  debug_tokens_shapes: 36,
};

const expectedTargets: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  debug_tokens_colors: { debug_tokens_red: 18, debug_tokens_blue: 18 },
  debug_tokens_three_colors: {
    debug_tokens_red: 14,
    debug_tokens_blue: 14,
    debug_tokens_yellow: 14,
  },
  debug_letters_sounds: {
    debug_letters_vowels: 10,
    debug_letters_consonants: 21,
  },
  debug_letters_alphabet: {
    debug_letters_vowels: 10,
    debug_letters_consonants: 21,
    debug_letters_signs: 2,
  },
  debug_tokens_shapes: {
    debug_shape_circle: 12,
    debug_shape_square: 12,
    debug_shape_triangle: 12,
  },
};

describe("debug token and alphabet levels", () => {
  it("matches the level and manifest schemas with complete debug-localized content", () => {
    expect(contentManifestSchema.safeParse(TOKEN_MANIFEST).success).toBe(true);
    for (const level of TOKEN_LEVELS) {
      expect(levelDefinitionSchema.safeParse(level).success, level.id).toBe(true);
      expect(level.cards).toHaveLength(expectedCounts[level.id]);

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
        expect(TOKEN_STRINGS[key ?? ""], key).toBeTruthy();
      }

      const categoryCounts = Object.fromEntries(
        level.categories.map(({ id }) => [
          id,
          level.cards.filter(({ correctCategoryId }) => correctCategoryId === id).length,
        ]),
      );
      expect(categoryCounts).toEqual(expectedTargets[level.id]);
      expect(level.cards.every(({ visual }) => visual?.shape === "cutout")).toBe(true);
    }

    expect(TOKEN_MANIFEST.packs.map(({ id }) => id)).toEqual(["debug_tokens", "debug_letters"]);
    expect(TOKEN_MANIFEST.packs[0]?.levelIds).toEqual([
      "debug_tokens_colors",
      "debug_tokens_three_colors",
      "debug_tokens_shapes",
    ]);
    expect(TOKEN_MANIFEST.packs[1]?.levelIds).toEqual([
      "debug_letters_sounds",
      "debug_letters_alphabet",
    ]);
    const assets = new Set(TOKEN_ASSETS.map(({ id }) => id));
    for (const level of TOKEN_LEVELS)
      for (const { visual } of level.cards) expect(assets.has(visual?.assetId ?? "")).toBe(true);
  });

  it("classifies all Russian alphabet letters and keeps signs out of the sound level", () => {
    const sounds = TOKEN_LEVELS.find(({ id }) => id === "debug_letters_sounds");
    const alphabet = TOKEN_LEVELS.find(({ id }) => id === "debug_letters_alphabet");
    expect(sounds).toBeDefined();
    expect(alphabet).toBeDefined();

    const soundGlyphs = sounds?.cards.map(({ id }) => TOKEN_ART[id]?.glyph).sort();
    const alphabetGlyphs = alphabet?.cards.map(({ id }) => TOKEN_ART[id]?.glyph);
    expect(soundGlyphs).toHaveLength(31);
    expect(soundGlyphs).not.toContain("Ъ");
    expect(soundGlyphs).not.toContain("Ь");
    expect(alphabetGlyphs).toHaveLength(33);
    expect(new Set(alphabetGlyphs).size).toBe(33);
    expect(alphabetGlyphs).toContain("Ё");
    expect(alphabetGlyphs).toContain("Й");
    expect(alphabetGlyphs).toContain("Ъ");
    expect(alphabetGlyphs).toContain("Ь");

    const allLetterCards = alphabet?.cards ?? [];
    const vowelIds = allLetterCards
      .filter(({ correctCategoryId }) => correctCategoryId === "debug_letters_vowels")
      .map(({ id }) => id);
    const consonantIds = allLetterCards
      .filter(({ correctCategoryId }) => correctCategoryId === "debug_letters_consonants")
      .map(({ id }) => id);
    const signIds = allLetterCards
      .filter(({ correctCategoryId }) => correctCategoryId === "debug_letters_signs")
      .map(({ id }) => id);
    expect(vowelIds.map((id) => TOKEN_ART[id]?.glyph)).toEqual(
      expect.arrayContaining(["А", "Е", "Ё", "И", "О", "У", "Ы", "Э", "Ю", "Я"]),
    );
    expect(consonantIds.map((id) => TOKEN_ART[id]?.glyph)).toContain("Й");
    expect(signIds.map((id) => TOKEN_ART[id]?.glyph).sort()).toEqual(["Ъ", "Ь"]);
    expect(TOKEN_ART.debug_letter_yo).toMatchObject({
      shape: "square",
      color: "cream",
      glyph: "Ё",
    });
  });

  it("shares colored chip art and uses neutral cream art for shapes and letters", () => {
    const redAssets = TOKEN_LEVELS.flatMap(({ cards }) => cards)
      .filter(({ correctCategoryId }) => correctCategoryId === "debug_tokens_red")
      .map(({ visual }) => visual?.assetId);
    expect(new Set(redAssets)).toEqual(new Set(["debug_token_red"]));

    for (const { id, shape, color } of TOKEN_ASSETS.map(({ id }) => ({
      id,
      ...TOKEN_ART[id],
    })).filter(({ id }) => id.includes("cream"))) {
      expect(color, id).toBe("cream");
      expect(shape, id).toBeTruthy();
    }
    expect(TOKEN_ASSETS).toHaveLength(39);
  });
});

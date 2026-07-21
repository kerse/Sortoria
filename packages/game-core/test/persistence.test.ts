import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ContentManifest } from "@sortoria/game-contracts";
import {
  DEFAULT_SETTINGS,
  createProgress,
  decodeProgress,
  decodeSettings,
  decodeWithBackup,
  encodeProgress,
  encodeSettings,
  recordCompletion,
  type Settings,
} from "../src/index.js";

function fixture(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`./fixtures/persistence/${name}.json`, import.meta.url), "utf8"),
  );
}

const manifest: ContentManifest = {
  schemaVersion: 1,
  contentVersion: "2.0.0",
  defaultLocale: "en",
  supportedLocales: ["en"],
  packs: [
    {
      id: "pack_1",
      order: 0,
      titleKey: "packs.pack_1.title",
      descriptionKey: "packs.pack_1.description",
      levelIds: ["level_1"],
      accessRule: "free",
    },
    {
      id: "pack_2",
      order: 1,
      titleKey: "packs.pack_2.title",
      descriptionKey: "packs.pack_2.description",
      levelIds: ["level_2"],
      accessRule: "free",
    },
  ],
  assets: [],
};

function manifestWithOnlyLevel(levelId: string): ContentManifest {
  const firstPack = manifest.packs[0];
  if (!firstPack) throw new Error("missing fixture pack");
  return { ...manifest, packs: [{ ...firstPack, levelIds: [levelId] }] };
}

describe("settings codec", () => {
  it("round-trips every current settings combination", () => {
    fc.assert(
      fc.property(
        fc.record({
          soundEnabled: fc.boolean(),
          hapticsEnabled: fc.boolean(),
          reducedMotion: fc.constantFrom("system" as const, "on" as const, "off" as const),
        }),
        (settings: Settings) => {
          const document = encodeSettings(settings);
          expect(decodeSettings(document)).toEqual({
            ok: true,
            value: settings,
            migrated: false,
            document,
          });
        },
      ),
    );
  });

  it("migrates v1 through every sequential step and is idempotent", () => {
    const migrated = decodeSettings(fixture("settings-v1"));
    expect(migrated).toEqual({
      ok: true,
      value: { soundEnabled: false, hapticsEnabled: false, reducedMotion: "system" },
      migrated: true,
      document: {
        schemaVersion: 3,
        soundEnabled: false,
        hapticsEnabled: false,
        reducedMotion: "system",
      },
    });
    if (!migrated.ok) return;
    expect(decodeSettings(migrated.document)).toEqual({ ...migrated, migrated: false });
  });

  it("accepts current, quarantines corrupt and preserves future documents", () => {
    expect(decodeSettings(fixture("settings-current"))).toEqual({
      ok: true,
      value: { soundEnabled: false, hapticsEnabled: true, reducedMotion: "on" },
      migrated: false,
      document: fixture("settings-current"),
    });
    expect(decodeSettings(fixture("settings-corrupt"))).toEqual({
      ok: false,
      reason: "invalid",
      fallback: DEFAULT_SETTINGS,
      originalDisposition: "quarantine",
    });
    expect(decodeSettings(fixture("settings-future"))).toEqual({
      ok: false,
      reason: "future_version",
      fallback: DEFAULT_SETTINGS,
      originalDisposition: "preserve",
    });
  });
});

describe("progress codec", () => {
  it("round-trips current progress and derives unlocks", () => {
    const initial = createProgress(manifest);
    const completed = recordCompletion(initial, manifest, { levelId: "level_1", checks: 2 });
    if (!completed.ok) throw new Error(completed.error.code);
    const document = encodeProgress(completed.state, manifest);
    expect(decodeProgress(document, manifest)).toEqual({
      ok: true,
      value: completed.state,
      migrated: false,
      document,
    });
    expect(decodeProgress(fixture("progress-current"), manifest)).toEqual({
      ok: true,
      value: completed.state,
      migrated: false,
      document: fixture("progress-current"),
    });
  });

  it("migrates sequentially, applies aliases/removals and is idempotent", () => {
    const migrated = decodeProgress(fixture("progress-v1"), manifest, {
      levelAliases: { old_level: "level_1" },
      removedLevelIds: ["removed_level"],
      replayAfterContentVersion: {},
    });
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.migrated).toBe(true);
    expect(migrated.value.bestResults).toEqual({ level_1: { checks: 4 } });
    expect(migrated.value.unlockedPackIds).toEqual(["pack_1", "pack_2"]);
    expect(decodeProgress(migrated.document, manifest)).toEqual({ ...migrated, migrated: false });
  });

  it("keeps the better result when an alias merges IDs", () => {
    const result = decodeProgress(
      {
        schemaVersion: 3,
        contentVersion: "1.0.0",
        bestResults: { old_level: { checks: 2 }, level_1: { checks: 5 } },
      },
      manifest,
      {
        levelAliases: { old_level: "level_1" },
        removedLevelIds: [],
        replayAfterContentVersion: {},
      },
    );
    expect(result.ok && result.value.bestResults).toEqual({ level_1: { checks: 2 } });
    expect(result.ok && result.migrated).toBe(true);
  });

  it("round-trips the valid prototype-like level ID constructor", () => {
    const constructorManifest = manifestWithOnlyLevel("constructor");
    const completed = recordCompletion(createProgress(constructorManifest), constructorManifest, {
      levelId: "constructor",
      checks: 3,
    });
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    expect(completed.state.bestResults).toEqual({ constructor: { checks: 3 } });
    const restored = decodeProgress(
      encodeProgress(completed.state, constructorManifest),
      constructorManifest,
    );
    expect(restored.ok && restored.value).toEqual(completed.state);
  });

  it("merges an alias into constructor without prototype collisions", () => {
    const constructorManifest = manifestWithOnlyLevel("constructor");
    const result = decodeProgress(
      {
        schemaVersion: 3,
        contentVersion: "1.0.0",
        bestResults: { old_level: { checks: 2 }, constructor: { checks: 5 } },
      },
      constructorManifest,
      {
        levelAliases: { old_level: "constructor" },
        removedLevelIds: [],
        replayAfterContentVersion: {},
      },
    );
    expect(result.ok && result.value.bestResults).toEqual({ constructor: { checks: 2 } });
  });

  it("invalidates completion for a semantic correction that requires replay", () => {
    const result = decodeProgress(
      {
        schemaVersion: 3,
        contentVersion: "1.0.0",
        bestResults: { level_1: { checks: 2 } },
      },
      manifest,
      {
        levelAliases: {},
        removedLevelIds: [],
        replayAfterContentVersion: { level_1: "2.0.0" },
      },
    );
    expect(result.ok && result.value.bestResults).toEqual({});
    expect(result.ok && result.migrated).toBe(true);
  });

  it("invalidates an aliased completion when the renamed target also requires replay", () => {
    const result = decodeProgress(
      {
        schemaVersion: 3,
        contentVersion: "1.0.0",
        bestResults: { old_level: { checks: 2 } },
      },
      manifest,
      {
        levelAliases: { old_level: "level_1" },
        removedLevelIds: [],
        replayAfterContentVersion: { level_1: "2.0.0" },
      },
    );
    expect(result.ok && result.value.bestResults).toEqual({});
  });

  it("preserves a completion earned at or after the semantic correction version", () => {
    const completed = recordCompletion(createProgress(manifest), manifest, {
      levelId: "level_1",
      checks: 2,
    });
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    const result = decodeProgress(encodeProgress(completed.state, manifest), manifest, {
      levelAliases: {},
      removedLevelIds: [],
      replayAfterContentVersion: { level_1: "2.0.0" },
    });
    expect(result.ok && result.value.bestResults).toEqual({ level_1: { checks: 2 } });
    expect(result.ok && result.migrated).toBe(false);
  });

  it("conservatively invalidates legacy v1 and v2 completions after a semantic correction", () => {
    const policy = {
      levelAliases: { old_level: "level_1" },
      removedLevelIds: ["removed_level"],
      replayAfterContentVersion: { level_1: "2.0.0" },
    };
    for (const document of [
      fixture("progress-v1"),
      { schemaVersion: 2, bestResults: { level_1: { checks: 3 } } },
    ]) {
      const result = decodeProgress(document, manifest, policy);
      expect(result.ok && result.value.bestResults).toEqual({});
      expect(result.ok && result.migrated).toBe(true);
    }
  });

  it("preserves same-schema progress from a newer content version", () => {
    const result = decodeProgress(
      {
        schemaVersion: 3,
        contentVersion: "3.0.0",
        bestResults: { level_1: { checks: 2 } },
      },
      manifest,
    );
    expect(result).toEqual({
      ok: false,
      reason: "future_version",
      fallback: createProgress(manifest),
      originalDisposition: "preserve",
    });
  });

  it("resolves alias chains before removal and replay policy", () => {
    const document = {
      schemaVersion: 3,
      contentVersion: "1.0.0",
      bestResults: { oldest_level: { checks: 2 } },
    };
    const removed = decodeProgress(document, manifest, {
      levelAliases: { oldest_level: "old_level", old_level: "removed_level" },
      removedLevelIds: ["removed_level"],
      replayAfterContentVersion: {},
    });
    expect(removed.ok && removed.value.bestResults).toEqual({});
    const replayed = decodeProgress(document, manifest, {
      levelAliases: { oldest_level: "old_level", old_level: "level_1" },
      removedLevelIds: [],
      replayAfterContentVersion: { level_1: "2.0.0" },
    });
    expect(replayed.ok && replayed.value.bestResults).toEqual({});
  });

  it("quarantines corrupt/unknown IDs and preserves future versions", () => {
    for (const document of [
      fixture("progress-corrupt"),
      { schemaVersion: 3, contentVersion: "2.0.0", bestResults: { unknown: { checks: 1 } } },
    ]) {
      const result = decodeProgress(document, manifest);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.reason).toBe("invalid");
      expect(result.originalDisposition).toBe("quarantine");
    }
    const future = decodeProgress(fixture("progress-future"), manifest);
    expect(future.ok).toBe(false);
    if (future.ok) return;
    expect(future.reason).toBe("future_version");
    expect(future.originalDisposition).toBe("preserve");
  });

  it("round-trips property-generated best results without worsening them", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1000 }), (checks) => {
        const completed = recordCompletion(createProgress(manifest), manifest, {
          levelId: "level_1",
          checks,
        });
        if (!completed.ok) throw new Error(completed.error.code);
        const restored = decodeProgress(encodeProgress(completed.state, manifest), manifest);
        expect(restored.ok && restored.value).toEqual(completed.state);
      }),
    );
  });
});

describe("interrupted write recovery policy", () => {
  it("uses a valid backup after an interrupted/corrupt primary write", () => {
    const previous = encodeSettings({
      soundEnabled: false,
      hapticsEnabled: true,
      reducedMotion: "off",
    });
    const recovery = decodeWithBackup(
      { schemaVersion: 3, truncated: true },
      previous,
      decodeSettings,
    );
    expect(recovery.source).toBe("backup");
    expect(recovery.result.ok && recovery.result.value).toEqual({
      soundEnabled: false,
      hapticsEnabled: true,
      reducedMotion: "off",
    });
  });

  it("does not replace an unknown future primary with an older backup", () => {
    const recovery = decodeWithBackup(
      fixture("settings-future"),
      fixture("settings-current"),
      decodeSettings,
    );
    expect(recovery.source).toBe("primary");
    expect(recovery.result.ok).toBe(false);
    if (recovery.result.ok) return;
    expect(recovery.result.originalDisposition).toBe("preserve");
  });

  it("preserves an unknown future backup when the primary is corrupt", () => {
    const recovery = decodeWithBackup(
      { schemaVersion: 3, truncated: true },
      fixture("settings-future"),
      decodeSettings,
    );
    expect(recovery.source).toBe("backup");
    expect(recovery.result.ok).toBe(false);
    if (recovery.result.ok) return;
    expect(recovery.result).toEqual(
      expect.objectContaining({ reason: "future_version", originalDisposition: "preserve" }),
    );
  });
});

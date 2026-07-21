import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ContentManifest } from "@sortoria/game-contracts";
import { createProgress, recordCompletion } from "../src/index.js";

const manifest: ContentManifest = {
  schemaVersion: 1,
  contentVersion: "1.0.0",
  defaultLocale: "en",
  supportedLocales: ["en"],
  packs: [
    {
      id: "pack_2",
      order: 1,
      titleKey: "packs.pack_2.title",
      descriptionKey: "packs.pack_2.description",
      levelIds: ["level_2a"],
      accessRule: "free",
    },
    {
      id: "pack_1",
      order: 0,
      titleKey: "packs.pack_1.title",
      descriptionKey: "packs.pack_1.description",
      levelIds: ["level_1a", "level_1b"],
      accessRule: "free",
    },
    {
      id: "pack_3",
      order: 2,
      titleKey: "packs.pack_3.title",
      descriptionKey: "packs.pack_3.description",
      levelIds: ["level_3a"],
      accessRule: "free",
    },
  ],
  assets: [],
};

describe("progress reducer", () => {
  it("unlocks packs strictly by order after every prior-pack level completes", () => {
    const initial = createProgress(manifest);
    expect(initial.unlockedPackIds).toEqual(["pack_1"]);
    const first = recordCompletion(initial, manifest, { levelId: "level_1b", checks: 3 });
    expect(first.ok && first.state.unlockedPackIds).toEqual(["pack_1"]);
    if (!first.ok) return;
    const second = recordCompletion(first.state, manifest, { levelId: "level_1a", checks: 2 });
    expect(second.ok && second.state.unlockedPackIds).toEqual(["pack_1", "pack_2"]);
    expect(second.ok && second.events).toContainEqual({ type: "pack_unlocked", packId: "pack_2" });
    if (!second.ok) return;
    const third = recordCompletion(second.state, manifest, { levelId: "level_2a", checks: 1 });
    expect(third.ok && third.state.unlockedPackIds).toEqual(["pack_1", "pack_2", "pack_3"]);
  });

  it("rejects unknown, locked and invalid completions without changing progress", () => {
    const state = createProgress(manifest);
    expect(recordCompletion(state, manifest, { levelId: "missing", checks: 1 })).toEqual({
      ok: false,
      state,
      error: { code: "invalid_level", subject: "missing" },
    });
    expect(recordCompletion(state, manifest, { levelId: "level_2a", checks: 1 })).toEqual({
      ok: false,
      state,
      error: { code: "locked_level", subject: "level_2a" },
    });
    expect(recordCompletion(state, manifest, { levelId: "level_1a", checks: 0 })).toEqual({
      ok: false,
      state,
      error: { code: "invalid_result", subject: "level_1a" },
    });
  });

  it("never worsens a best result on replay", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: 1, maxLength: 100 }),
        (checks) => {
          let state = createProgress(manifest);
          for (const value of checks) {
            const result = recordCompletion(state, manifest, {
              levelId: "level_1a",
              checks: value,
            });
            if (!result.ok) throw new Error(result.error.code);
            state = result.state;
          }
          expect(state.bestResults.level_1a?.checks).toBe(Math.min(...checks));
        },
      ),
    );
  });

  it("preserves state identity for a non-improving repeated result", () => {
    const initial = createProgress(manifest);
    const first = recordCompletion(initial, manifest, { levelId: "level_1a", checks: 2 });
    if (!first.ok) throw new Error(first.error.code);
    const repeated = recordCompletion(first.state, manifest, { levelId: "level_1a", checks: 4 });
    expect(repeated.ok && repeated.state).toBe(first.state);
    expect(repeated.ok && repeated.events).toEqual([
      { type: "completion_recorded", levelId: "level_1a", improved: false },
    ]);
  });
});

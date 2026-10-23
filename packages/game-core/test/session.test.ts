import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { LevelDefinition } from "@sortoria/game-contracts";
import {
  createSession,
  dispatchSession,
  normalizeZOrder,
  type SessionCommand,
  type SessionState,
} from "../src/index.js";

function levelWithCards(count: number): LevelDefinition {
  return {
    id: "test_level",
    packId: "test_pack",
    order: 0,
    titleKey: "levels.test.title",
    difficulty: 1,
    mode: "single_category",
    categories: [
      { id: "left", titleKey: "categories.left", order: 0 },
      { id: "right", titleKey: "categories.right", order: 1 },
    ],
    cards: Array.from({ length: count }, (_, index) => ({
      id: `card_${index}`,
      titleKey: `cards.card_${index}.title`,
      correctCategoryId: index % 2 === 0 ? "left" : "right",
      explanationKey: `cards.card_${index}.explanation`,
    })),
    completionKey: "levels.test.completion",
  };
}

describe("session creation", () => {
  it("is deterministic for the same level and canonical seed", () => {
    const level = levelWithCards(8);
    expect(createSession(level, 42)).toEqual(createSession(level, 42));
    expect(createSession(level, 42)).not.toEqual(createSession(level, 43));
    expect(createSession(level, 0x1_0000_002a)).toEqual(createSession(level, 42));
  });

  it("retains its logical layout profile across restart", () => {
    const level = levelWithCards(2);
    const profile = { initialContainerId: "deck", maxRotation: 3 } as const;
    const state = createSession(level, 7, profile);
    const result = dispatchSession(state, level, { type: "restart_session" });
    expect(result.ok && result.state).toEqual(createSession(level, 7, profile));
    expect(result.ok && result.state.layoutProfile).toEqual(profile);
  });

  it("creates exactly one bounded, container-local pose per card for 1–64 cards", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 64 }), fc.nat(), (count, seed) => {
        const level = levelWithCards(count);
        const state = createSession(level, seed);
        expect(Object.keys(state.cards)).toEqual(level.cards.map(({ id }) => id));
        for (const card of Object.values(state.cards)) {
          expect(card.placement.containerId).toBe("table");
          expect(card.placement.x).toBeGreaterThanOrEqual(0);
          expect(card.placement.x).toBeLessThanOrEqual(10_000);
          expect(card.placement.y).toBeGreaterThanOrEqual(0);
          expect(card.placement.y).toBeLessThanOrEqual(10_000);
          expect(card.rotation).toBeGreaterThanOrEqual(-8);
          expect(card.rotation).toBeLessThanOrEqual(8);
          expect(Number.isSafeInteger(card.placement.z)).toBe(true);
        }
      }),
    );
  });

  it.each([0, 65])("rejects an invalid %i-card level", (count) => {
    expect(() => createSession(levelWithCards(count), 1)).toThrow(RangeError);
  });
});

describe("session commands", () => {
  it("moves only the selected card and lifts it in the destination container", () => {
    const level = levelWithCards(3);
    const before = createSession(level, 7);
    const sibling = before.cards.card_1;
    const result = dispatchSession(before, level, {
      type: "move_card",
      cardId: "card_0",
      destination: { containerId: "left", x: 2500, y: 7500, rotation: -3.25 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(before.cards.card_0?.placement.containerId).toBe("table");
    expect(result.state.cards.card_0).toEqual({
      placement: { containerId: "left", x: 2500, y: 7500, z: 0 },
      rotation: -3.25,
    });
    expect(result.state.cards.card_1).toBe(sibling);
    expect(result.events).toEqual([{ type: "card_moved", cardId: "card_0", containerId: "left" }]);
  });

  it.each([
    {
      name: "card",
      command: {
        type: "move_card" as const,
        cardId: "missing",
        destination: { containerId: "left", x: 0, y: 0, rotation: 0 },
      },
      code: "invalid_card",
    },
    {
      name: "container",
      command: {
        type: "move_card" as const,
        cardId: "card_0",
        destination: { containerId: "missing", x: 0, y: 0, rotation: 0 },
      },
      code: "invalid_container",
    },
    {
      name: "coordinate",
      command: {
        type: "move_card" as const,
        cardId: "card_0",
        destination: { containerId: "left", x: 10_001, y: 0, rotation: 0 },
      },
      code: "invalid_coordinate",
    },
    {
      name: "rotation",
      command: {
        type: "move_card" as const,
        cardId: "card_0",
        destination: { containerId: "left", x: 0, y: 0, rotation: 9 },
      },
      code: "invalid_rotation",
    },
  ])("rejects an invalid $name without changing state", ({ command, code }) => {
    const level = levelWithCards(2);
    const state = createSession(level, 1);
    const result = dispatchSession(state, level, command);
    expect(result).toEqual({ ok: false, state, error: expect.objectContaining({ code }) });
  });

  it("protects completed state from moves but permits an explicit restart", () => {
    const level = levelWithCards(2);
    const sorting = createSession(level, 5);
    const completed: SessionState = { ...sorting, phase: "completed" };
    const move = dispatchSession(completed, level, {
      type: "move_card",
      cardId: "card_0",
      destination: { containerId: "left", x: 0, y: 0, rotation: 0 },
    });
    expect(move).toEqual({ ok: false, state: completed, error: { code: "invalid_phase" } });
    const restart = dispatchSession(completed, level, { type: "restart_session" });
    expect(restart.ok && restart.state).toEqual(createSession(level, 5));
  });

  it("rejects level mismatch and invalid restart seed as typed errors", () => {
    const level = levelWithCards(2);
    const state = createSession(level, 5);
    expect(
      dispatchSession(state, { ...level, id: "another_level" }, { type: "restart_session" }),
    ).toEqual({
      ok: false,
      state,
      error: { code: "level_mismatch", subject: "another_level" },
    });
    expect(dispatchSession(state, level, { type: "restart_session", seed: -1 })).toEqual({
      ok: false,
      state,
      error: { code: "invalid_seed" },
    });
  });

  it("rejects an unknown runtime command without changing state", () => {
    const level = levelWithCards(2);
    const state = createSession(level, 5);
    const command = { type: "bogus" } as unknown as SessionCommand;
    expect(dispatchSession(state, level, command)).toEqual({
      ok: false,
      state,
      error: { code: "invalid_command" },
    });
  });

  it("keeps z safe after many repeated lifts", () => {
    const level = levelWithCards(18);
    let state = createSession(level, 11);
    for (let index = 0; index < 20_000; index += 1) {
      const cardId = `card_${index % 18}`;
      const result = dispatchSession(state, level, {
        type: "move_card",
        cardId,
        destination: { containerId: "table", x: index % 10_001, y: 0, rotation: 0 },
      });
      if (!result.ok) throw new Error(result.error.code);
      state = result.state;
    }
    expect(
      Object.values(state.cards).every(
        ({ placement }) =>
          Number.isSafeInteger(placement.z) && placement.z >= 0 && placement.z < 72,
      ),
    ).toBe(true);
  });

  it("normalizes only near-overflow destination siblings before lifting", () => {
    const level = levelWithCards(5);
    const initial = createSession(level, 1);
    const card0 = initial.cards.card_0;
    const card1 = initial.cards.card_1;
    const card2 = initial.cards.card_2;
    const card3 = initial.cards.card_3;
    const card4 = initial.cards.card_4;
    if (!card0 || !card1 || !card2 || !card3 || !card4) throw new Error("missing test cards");
    const nearOverflow: SessionState = {
      ...initial,
      cards: {
        card_0: card0,
        card_1: {
          ...card1,
          placement: {
            ...card1.placement,
            containerId: "left",
            z: Number.MAX_SAFE_INTEGER - 4,
          },
        },
        card_2: {
          ...card2,
          placement: {
            ...card2.placement,
            containerId: "left",
            z: Number.MAX_SAFE_INTEGER - 3,
          },
        },
        card_3: card3,
        card_4: { ...card4, placement: { ...card4.placement, containerId: "right" } },
      },
    };
    const result = dispatchSession(nearOverflow, level, {
      type: "move_card",
      cardId: "card_0",
      destination: { containerId: "left", x: 1, y: 2, rotation: 3 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.cards.card_0?.placement.z).toBe(2);
    expect(result.state.cards.card_1?.placement.z).toBe(0);
    expect(result.state.cards.card_2?.placement.z).toBe(1);
    expect(result.state.cards.card_3).toBe(card3);
    expect(result.state.cards.card_4).toBe(nearOverflow.cards.card_4);
  });

  it("normalizes ties by stable card identity", () => {
    const level = levelWithCards(3);
    const state = createSession(level, 1);
    const tied = Object.fromEntries(
      Object.entries(state.cards).map(([id, card]) => [
        id,
        { ...card, placement: { ...card.placement, z: 7 } },
      ]),
    );
    const normalized = normalizeZOrder(tied);
    expect(["card_0", "card_1", "card_2"].map((id) => normalized[id]?.placement.z)).toEqual([
      0, 1, 2,
    ]);
  });

  it("uses locale-independent code-unit identity order for z ties", () => {
    const state = createSession(levelWithCards(2), 1);
    const first = state.cards.card_0;
    const second = state.cards.card_1;
    if (!first || !second) throw new Error("missing test cards");
    const normalized = normalizeZOrder({
      ä: { ...first, placement: { ...first.placement, z: 0 } },
      z: { ...second, placement: { ...second.placement, z: 0 } },
    });
    expect(normalized.z?.placement.z).toBe(0);
    expect(normalized.ä?.placement.z).toBe(1);
  });

  it("is deterministic for arbitrary valid command sequences", () => {
    const level = levelWithCards(6);
    const commandArbitrary = fc.record({
      card: fc.integer({ min: 0, max: 5 }),
      container: fc.constantFrom("table", "left", "right"),
      x: fc.integer({ min: 0, max: 10_000 }),
      y: fc.integer({ min: 0, max: 10_000 }),
      rotation: fc.integer({ min: -8, max: 8 }),
    });
    fc.assert(
      fc.property(fc.nat(), fc.array(commandArbitrary, { maxLength: 100 }), (seed, commands) => {
        const run = () =>
          commands.reduce(
            (state, command) => {
              const result = dispatchSession(state, level, {
                type: "move_card",
                cardId: `card_${command.card}`,
                destination: {
                  containerId: command.container,
                  x: command.x,
                  y: command.y,
                  rotation: command.rotation,
                },
              });
              if (!result.ok) throw new Error(result.error.code);
              return result.state;
            },
            createSession(level, seed),
          );
        const result = run();
        expect(result).toEqual(run());
        for (const containerId of ["table", "left", "right"]) {
          const zValues = Object.values(result.cards)
            .filter(({ placement }) => placement.containerId === containerId)
            .map(({ placement }) => placement.z);
          expect(new Set(zValues).size).toBe(zValues.length);
          expect(zValues.every((z) => Number.isSafeInteger(z) && z >= 0 && z <= 64)).toBe(true);
        }
      }),
    );
  });
});

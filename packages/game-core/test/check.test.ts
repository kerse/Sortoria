import { describe, expect, it } from "vitest";
import type { LevelDefinition } from "@sortoria/game-contracts";
import { createSession, dispatchSession, type SessionState } from "../src/index.js";

const level: LevelDefinition = {
  id: "check_level",
  packId: "check_pack",
  order: 0,
  titleKey: "levels.check.title",
  difficulty: 1,
  mode: "single_category",
  categories: [
    { id: "left", titleKey: "categories.left", order: 0 },
    { id: "right", titleKey: "categories.right", order: 1 },
  ],
  cards: [
    {
      id: "card_0",
      titleKey: "cards.card_0.title",
      correctCategoryId: "left",
      explanationKey: "cards.card_0.explanation",
    },
    {
      id: "card_1",
      titleKey: "cards.card_1.title",
      correctCategoryId: "right",
      explanationKey: "cards.card_1.explanation",
    },
    {
      id: "card_2",
      titleKey: "cards.card_2.title",
      correctCategoryId: "left",
      explanationKey: "cards.card_2.explanation",
    },
  ],
  completionKey: "levels.check.completion",
};

function move(state: SessionState, cardId: string, containerId: string): SessionState {
  const result = dispatchSession(state, level, {
    type: "move_card",
    cardId,
    destination: { containerId, x: 100, y: 200, rotation: 0 },
  });
  if (!result.ok) throw new Error(result.error.code);
  return result.state;
}

describe("check flow", () => {
  it("rejects an incomplete table without changing state or check count", () => {
    const state = createSession(level, 1);
    expect(dispatchSession(state, level, { type: "check_session" })).toEqual({
      ok: false,
      state,
      error: { code: "incomplete", subject: "card_0" },
    });
  });

  it("distinguishes repeated checks without changing the layout", () => {
    let state = createSession(level, 1);
    state = move(state, "card_0", "right");
    state = move(state, "card_1", "left");
    state = move(state, "card_2", "left");
    const cards = state.cards;
    const first = dispatchSession(state, level, { type: "check_session" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.state.cards).toBe(cards);
    expect(first.state.phase).toBe("errors_visible");
    expect(first.state.feedback).toEqual({ card_0: "incorrect", card_1: "incorrect" });
    expect(first.events).toEqual([
      {
        type: "check_completed",
        checkNumber: 1,
        correct: false,
        incorrectCardIds: ["card_0", "card_1"],
      },
    ]);
    const second = dispatchSession(first.state, level, { type: "check_session" });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.state.cards).toBe(cards);
    expect(second.state.checks).toBe(2);
    expect(second.events[0]).toEqual(expect.objectContaining({ checkNumber: 2 }));
  });

  it("clears only moved-card stale feedback and completes after correction", () => {
    let state = createSession(level, 2);
    state = move(state, "card_0", "right");
    state = move(state, "card_1", "left");
    state = move(state, "card_2", "left");
    const checked = dispatchSession(state, level, { type: "check_session" });
    if (!checked.ok) throw new Error(checked.error.code);
    const card1 = checked.state.cards.card_1;
    const corrected0 = move(checked.state, "card_0", "left");
    expect(corrected0.feedback).toEqual({ card_1: "incorrect" });
    expect(corrected0.phase).toBe("errors_visible");
    expect(corrected0.cards.card_1).toBe(card1);
    const corrected1 = move(corrected0, "card_1", "right");
    expect(corrected1.feedback).toEqual({});
    expect(corrected1.phase).toBe("sorting");
    const completed = dispatchSession(corrected1, level, { type: "check_session" });
    expect(completed.ok).toBe(true);
    if (!completed.ok) return;
    expect(completed.state.phase).toBe("completed");
    expect(completed.state.checks).toBe(2);
    expect(completed.events).toEqual([
      { type: "check_completed", checkNumber: 2, correct: true, incorrectCardIds: [] },
    ]);
  });

  it("replay restores the deterministic initial layout and clears check state", () => {
    let state = createSession(level, 9);
    state = move(state, "card_0", "right");
    state = move(state, "card_1", "left");
    state = move(state, "card_2", "left");
    const checked = dispatchSession(state, level, { type: "check_session" });
    if (!checked.ok) throw new Error(checked.error.code);
    const replay = dispatchSession(checked.state, level, { type: "restart_session" });
    expect(replay.ok && replay.state).toEqual(createSession(level, 9));
  });
});

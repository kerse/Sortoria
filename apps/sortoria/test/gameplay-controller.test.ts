import type { ContentManifest, LevelDefinition } from "@sortoria/game-contracts";
import { describe, expect, it, vi } from "vitest";
import { createGameplayController } from "../src/features/gameplay/controller.js";

const level: LevelDefinition = {
  id: "flow_level",
  packId: "flow_pack",
  order: 0,
  titleKey: "levels.flow.title",
  difficulty: 1,
  mode: "single_category",
  categories: [
    { id: "food", titleKey: "categories.food", order: 0 },
    { id: "not_food", titleKey: "categories.not_food", order: 1 },
  ],
  cards: [
    {
      id: "apple",
      titleKey: "cards.apple.title",
      correctCategoryId: "food",
      explanationKey: "cards.apple.explanation",
    },
    {
      id: "stone",
      titleKey: "cards.stone.title",
      correctCategoryId: "not_food",
      explanationKey: "cards.stone.explanation",
    },
  ],
  completionKey: "levels.flow.completion",
};

const manifest: ContentManifest = {
  schemaVersion: 1,
  contentVersion: "test-1",
  defaultLocale: "en",
  supportedLocales: ["en"],
  packs: [
    {
      id: "flow_pack",
      order: 0,
      titleKey: "packs.flow.title",
      descriptionKey: "packs.flow.description",
      levelIds: [level.id],
      accessRule: "free",
    },
  ],
  assets: [],
};

function move(
  controller: ReturnType<typeof createGameplayController>,
  cardId: string,
  containerId: string,
): boolean {
  return controller.move({ cardId, containerId, x: 5000, y: 5000 });
}

describe("gameplay check and completion flow", () => {
  it("requires an empty tray and reveals no explanations before completion", () => {
    const controller = createGameplayController({ level, manifest, seed: 1 });
    expect(controller.model()).toEqual(
      expect.objectContaining({
        status: "sorting",
        trayCount: 2,
        canCheck: false,
      }),
    );
    expect(controller.check()).toBe(false);
    expect(controller.model().session.checks).toBe(0);
  });

  it("persists the physical landing rotation with the placement", () => {
    const controller = createGameplayController({ level, manifest, seed: 1 });
    expect(
      controller.move({
        cardId: "apple",
        containerId: "food",
        x: 5000,
        y: 5000,
        rotation: 1.25,
      }),
    ).toBe(true);
    expect(controller.model().session.cards.apple?.rotation).toBe(1.25);
  });

  it("marks errors without moving cards, supports correction and records completion", () => {
    const controller = createGameplayController({ level, manifest, seed: 2 });
    const listener = vi.fn();
    controller.subscribe(listener);
    expect(move(controller, "apple", "not_food")).toBe(true);
    expect(move(controller, "stone", "not_food")).toBe(true);
    expect(controller.model().canCheck).toBe(true);
    const placementsBeforeCheck = controller.model().session.cards;
    expect(controller.check()).toBe(true);
    expect(controller.model()).toEqual(
      expect.objectContaining({
        status: "needs_correction",
        incorrectCount: 1,
      }),
    );
    expect(controller.model().session.cards).toBe(placementsBeforeCheck);
    expect(controller.model().session.feedback).toEqual({ apple: "incorrect" });

    expect(move(controller, "apple", "food")).toBe(true);
    expect(controller.model()).toEqual(
      expect.objectContaining({ status: "sorting", incorrectCount: 0, canCheck: true }),
    );
    expect(controller.check()).toBe(true);
    expect(controller.model()).toEqual(
      expect.objectContaining({
        status: "completed",
        canCheck: false,
        bestChecks: 2,
      }),
    );
    expect(listener).toHaveBeenCalledTimes(5);
  });

  it("locks a completed table and replay never worsens the best result", () => {
    const controller = createGameplayController({ level, manifest, seed: 3 });
    move(controller, "apple", "not_food");
    move(controller, "stone", "not_food");
    controller.check();
    move(controller, "apple", "food");
    controller.check();
    const completed = controller.model().session;
    expect(move(controller, "stone", "food")).toBe(false);
    expect(controller.model().session).toBe(completed);
    expect(controller.replay()).toBe(true);
    expect(controller.model()).toEqual(
      expect.objectContaining({ status: "sorting", trayCount: 2, bestChecks: 2 }),
    );
    move(controller, "apple", "food");
    move(controller, "stone", "not_food");
    controller.check();
    expect(controller.model().bestChecks).toBe(1);
    controller.replay();
    move(controller, "apple", "not_food");
    move(controller, "stone", "not_food");
    controller.check();
    move(controller, "apple", "food");
    controller.check();
    expect(controller.model().bestChecks).toBe(1);
  });
});

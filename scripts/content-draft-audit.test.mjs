import { describe, expect, it } from "vitest";
import { auditDraftDocument } from "./content-draft-audit.mjs";
import history from "../packages/game-content/editorial/drafts/history_starter.json" with {
  type: "json",
};
import science from "../packages/game-content/editorial/drafts/science_starter.json" with {
  type: "json",
};
import geography from "../packages/game-content/editorial/drafts/geography_starter.json" with {
  type: "json",
};
import nature from "../packages/game-content/editorial/drafts/nature_starter.json" with {
  type: "json",
};
import culture from "../packages/game-content/editorial/drafts/culture_starter.json" with {
  type: "json",
};
import satisfying from "../packages/game-content/editorial/drafts/satisfying_starter.json" with {
  type: "json",
};

describe("content draft audit", () => {
  it("accepts the isolated history authoring draft", () => {
    expect(auditDraftDocument(history)).toMatchObject({
      packId: "history_starter",
      levelCount: 2,
      claimCount: 16,
      releaseReady: false,
    });
  });

  it("accepts the isolated science authoring draft", () => {
    expect(auditDraftDocument(science)).toMatchObject({
      packId: "science_starter",
      levelCount: 2,
      claimCount: 16,
      releaseReady: false,
    });
  });

  it("accepts the isolated geography authoring draft", () => {
    expect(auditDraftDocument(geography)).toMatchObject({
      packId: "geography_starter",
      levelCount: 2,
      claimCount: 16,
      releaseReady: false,
    });
  });

  it("accepts the isolated nature authoring draft", () => {
    expect(auditDraftDocument(nature)).toMatchObject({
      packId: "nature_starter",
      levelCount: 2,
      claimCount: 16,
      releaseReady: false,
    });
  });

  it("accepts the isolated culture authoring draft", () => {
    expect(auditDraftDocument(culture)).toMatchObject({
      packId: "culture_starter",
      levelCount: 2,
      claimCount: 16,
      releaseReady: false,
    });
  });

  it("accepts the isolated satisfying authoring draft", () => {
    expect(auditDraftDocument(satisfying)).toMatchObject({
      packId: "satisfying_starter",
      levelCount: 2,
      claimCount: 16,
      releaseReady: false,
    });
  });

  it("rejects missing claim evidence", () => {
    const copy = structuredClone(history);
    copy.editorial[0].claims.pop();
    expect(() => auditDraftDocument(copy)).toThrow(/exactly cover/u);
  });

  it("rejects draft IDs found in shipped content", () => {
    expect(() => auditDraftDocument(history, '{"id":"history_starter"}')).toThrow(
      /must not occur/u,
    );
  });

  it("rejects fake approvals in a draft", () => {
    const copy = structuredClone(history);
    copy.editorial[0].claims[0].review.factChecker = "Someone";
    expect(() => auditDraftDocument(copy)).toThrow();
  });
});

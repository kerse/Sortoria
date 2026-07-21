import { describe, expect, it } from "vitest";
import { auditContentCorrections, correctionScopeSha256 } from "./content-correction-audit.mjs";

const manifest = {
  contentVersion: "2.0.0",
  packs: [{ levelIds: ["copy_level", "answer_level", "renamed_level"] }],
};

function correction(
  id: string,
  kind: string,
  progressAction: string,
  levelId: string,
  previousLevelId: string | null = null,
) {
  const entry = {
    id,
    kind,
    progressAction,
    fromContentVersion: "1.0.0",
    toContentVersion: "2.0.0",
    levelId,
    previousLevelId,
    reason: "Reviewed correction",
    reportedAt: "2026-07-21T10:00:00+02:00",
    sourceRefs: ["editorial/source"],
    decision: null as null | {
      decidedBy: string;
      role: string;
      approvedAt: string;
      scopeSha256: string;
    },
  };
  entry.decision = {
    decidedBy: "Human editor",
    role: "editorial_owner",
    approvedAt: "2026-07-21T11:00:00+02:00",
    scopeSha256: correctionScopeSha256(entry),
  };
  return entry;
}

function resign(entry: ReturnType<typeof correction>): void {
  entry.decision = {
    decidedBy: "Human editor",
    role: "editorial_owner",
    approvedAt: "2026-07-21T11:00:00+02:00",
    scopeSha256: correctionScopeSha256(entry),
  };
}

describe("content correction audit", () => {
  it("compiles preserve, replay, alias and removal decisions into runtime policy", () => {
    const ledger = {
      schemaVersion: 1,
      corrections: [
        correction("copy_fix", "copy", "preserve", "copy_level"),
        correction("answer_fix", "answer", "replay", "answer_level"),
        correction("rename_fix", "rename", "alias", "renamed_level", "old_level"),
        correction("remove_fix", "remove", "remove", "removed_level"),
      ],
    };
    expect(auditContentCorrections(ledger, manifest)).toEqual({
      ready: true,
      policy: {
        levelAliases: { old_level: "renamed_level" },
        removedLevelIds: ["removed_level"],
        replayAfterContentVersion: { answer_level: "2.0.0" },
      },
      issues: [],
    });
  });

  it("blocks an unapproved correction and stale approval scope", () => {
    const pending = correction("pending_fix", "answer", "replay", "answer_level");
    pending.decision = null;
    const stale = correction("stale_fix", "copy", "preserve", "copy_level");
    stale.reason = "Changed after approval";
    const codes = auditContentCorrections(
      { schemaVersion: 1, corrections: [pending, stale] },
      manifest,
    ).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining(["correction_decision_pending", "correction_scope_mismatch"]),
    );
  });

  it("enforces the semantic action table, version range and ID lifecycle", () => {
    const wrongAction = correction("wrong_action", "answer", "preserve", "answer_level");
    const badRename = correction("bad_rename", "rename", "alias", "missing_level");
    const badRemoval = correction("bad_remove", "remove", "remove", "copy_level");
    const badVersion = correction("bad_version", "copy", "preserve", "copy_level");
    badVersion.fromContentVersion = "2.0.0";
    const shippedRename = correction(
      "shipped_rename",
      "rename",
      "alias",
      "renamed_level",
      "copy_level",
    );
    const codes = auditContentCorrections(
      {
        schemaVersion: 1,
        corrections: [wrongAction, badRename, badRemoval, badVersion, shippedRename],
      },
      manifest,
    ).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "invalid_progress_action",
        "missing_previous_level_id",
        "correction_level_missing",
        "removed_level_still_shipped",
        "invalid_version_range",
        "renamed_source_still_shipped",
      ]),
    );
  });

  it("collapses historical semantic and rename chains onto the current level", () => {
    const answer = correction("historical_answer", "answer", "replay", "old_level");
    answer.toContentVersion = "1.1.0";
    resign(answer);
    const rename = correction("historical_rename", "rename", "alias", "renamed_level", "old_level");
    rename.fromContentVersion = "1.1.0";
    resign(rename);
    expect(
      auditContentCorrections({ schemaVersion: 1, corrections: [answer, rename] }, manifest),
    ).toEqual({
      ready: true,
      policy: {
        levelAliases: { old_level: "renamed_level" },
        removedLevelIds: [],
        replayAfterContentVersion: { renamed_level: "1.1.0" },
      },
      issues: [],
    });
  });

  it("collapses rename then removal so every historical ID is discarded", () => {
    const rename = correction(
      "rename_before_remove",
      "rename",
      "alias",
      "temporary_level",
      "old_level",
    );
    rename.toContentVersion = "1.5.0";
    resign(rename);
    const removal = correction("remove_after_rename", "remove", "remove", "temporary_level");
    removal.fromContentVersion = "1.5.0";
    resign(removal);
    expect(
      auditContentCorrections({ schemaVersion: 1, corrections: [rename, removal] }, manifest),
    ).toEqual({
      ready: true,
      policy: {
        levelAliases: { old_level: "temporary_level" },
        removedLevelIds: ["temporary_level"],
        replayAfterContentVersion: {},
      },
      issues: [],
    });
  });

  it("rejects rename into an ID that was already removed", () => {
    const removal = correction("remove_first", "remove", "remove", "temporary_level");
    removal.toContentVersion = "1.5.0";
    resign(removal);
    const rename = correction(
      "rename_after_remove",
      "rename",
      "alias",
      "temporary_level",
      "old_level",
    );
    rename.fromContentVersion = "1.5.0";
    resign(rename);
    const codes = auditContentCorrections(
      { schemaVersion: 1, corrections: [removal, rename] },
      manifest,
    ).issues.map(({ code }) => code);
    expect(codes).toContain("rename_target_not_new");
  });

  it("rejects semantic correction after the level was removed", () => {
    const removal = correction("remove_before_answer", "remove", "remove", "temporary_level");
    removal.toContentVersion = "1.5.0";
    resign(removal);
    const answer = correction("answer_after_remove", "answer", "replay", "temporary_level");
    answer.fromContentVersion = "1.5.0";
    resign(answer);
    const codes = auditContentCorrections(
      { schemaVersion: 1, corrections: [removal, answer] },
      manifest,
    ).issues.map(({ code }) => code);
    expect(codes).toContain("level_not_alive");
  });

  it("rejects decisions recorded before their report", () => {
    const entry = correction("early_decision", "copy", "preserve", "copy_level");
    if (!entry.decision) throw new Error("Expected decision fixture");
    entry.decision.approvedAt = "2026-07-21T09:00:00+02:00";
    expect(
      auditContentCorrections({ schemaVersion: 1, corrections: [entry] }, manifest).issues.map(
        ({ code }) => code,
      ),
    ).toContain("decision_before_report");
  });
});

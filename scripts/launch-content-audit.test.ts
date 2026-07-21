import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  auditLaunchContent,
  launchLocaleScopeSha256,
  launchPackScopeSha256,
  launchVolumeScopeSha256,
} from "./launch-content-audit.mjs";

const requiredThemes = ["history", "science", "geography", "nature", "culture", "satisfying"];
const locales = ["en", "es", "pt-BR", "de", "fr", "ja", "ko", "ru", "tr", "id"];

type Approval = Readonly<{
  approver: string;
  role: "product_owner" | "localization_owner" | "editorial_owner";
  approvedAt: string;
  scopeSha256: string;
}>;

function approval(role: Approval["role"], scopeSha256: string): Approval {
  return {
    approver: "Human owner",
    role,
    approvedAt: "2026-07-21T10:00:00+02:00",
    scopeSha256,
  };
}

function readyTarget(packCount = 6) {
  const themes = [...requiredThemes, ...Array.from({ length: packCount - 6 }, () => "optional")];
  const packs = themes.map((theme, order) => ({
    id: theme === "optional" ? `optional_starter_${order - 5}` : `${theme}_starter`,
    theme,
    order,
    status: "approved",
    approval: null as Approval | null,
  }));
  const plan = {
    schemaVersion: 1,
    decisionStatus: "approved",
    targetPackCount: packCount,
    levelsPerPack: 2,
    requiredThemes,
    locales: [...locales],
    packs,
    approvals: {
      volume: null as Approval | null,
      localeSet: null as Approval | null,
    },
  };
  const manifest = {
    contentVersion: "2.0.0",
    supportedLocales: [...locales],
    packs: packs.map(({ id, order }) => ({
      id,
      order,
      levelIds: [`${id}_one`, `${id}_two`],
    })),
  };
  plan.approvals.volume = approval("product_owner", launchVolumeScopeSha256(plan));
  plan.approvals.localeSet = approval("localization_owner", launchLocaleScopeSha256(plan));
  for (const pack of plan.packs)
    pack.approval = approval("editorial_owner", launchPackScopeSha256(plan, pack, manifest));
  return { plan, manifest };
}

describe("launch content audit", () => {
  it("passes approved and complete 6, 7 and 8 pack targets with ten locales", () => {
    for (const packCount of [6, 7, 8]) {
      const { plan, manifest } = readyTarget(packCount);
      expect(auditLaunchContent(plan, manifest)).toEqual({ ready: true, issues: [] });
    }
  });

  it("keeps proposed decisions and incomplete shipped content visibly blocked", () => {
    const { plan, manifest } = readyTarget();
    plan.decisionStatus = "proposed";
    plan.packs[0] = { ...plan.packs[0], status: "planned", approval: null };
    plan.approvals.volume = null;
    manifest.packs = [];
    manifest.supportedLocales = ["en"];
    const codes = auditLaunchContent(plan, manifest).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "product_decision_pending",
        "volume_approval_pending",
        "planned_pack_not_shipped",
        "locale_not_shipped",
      ]),
    );
  });

  it("rejects duplicate and out-of-order planned or shipped entries", () => {
    const { plan, manifest } = readyTarget();
    plan.packs[1] = { ...plan.packs[1], id: plan.packs[0].id, order: 8 };
    plan.locales[1] = "en";
    plan.requiredThemes[1] = "history";
    manifest.packs.push({ ...manifest.packs[0] });
    manifest.supportedLocales.push("en");
    manifest.packs.reverse();
    const codes = auditLaunchContent(plan, manifest).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "duplicate_pack",
        "duplicate_locale",
        "duplicate_theme",
        "invalid_pack_order",
        "duplicate_manifest_pack",
        "duplicate_manifest_locale",
        "invalid_manifest_pack_order",
        "manifest_locale_order_mismatch",
      ]),
    );
  });

  it("binds volume, locale and pack approvals to their exact reviewed scope", () => {
    const { plan, manifest } = readyTarget();
    plan.levelsPerPack = 3;
    plan.locales.reverse();
    manifest.contentVersion = "2.0.1";
    const codes = auditLaunchContent(plan, manifest).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "volume_approval_scope_mismatch",
        "locale_approval_scope_mismatch",
        "pack_approval_scope_mismatch",
      ]),
    );
  });

  it("rejects missing and wrong-role approvals plus level drift", () => {
    const { plan, manifest } = readyTarget();
    plan.approvals.volume = null;
    plan.approvals.localeSet = approval("product_owner", launchLocaleScopeSha256(plan));
    plan.packs[0].approval = null;
    plan.packs[1].approval = approval(
      "product_owner",
      launchPackScopeSha256(plan, plan.packs[1], manifest),
    );
    manifest.packs[3].levelIds.pop();
    const codes = auditLaunchContent(plan, manifest).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "volume_approval_pending",
        "invalid_locale_approver",
        "pack_approval_missing",
        "invalid_pack_approver",
        "level_target_mismatch",
      ]),
    );
  });

  it("rejects whitespace-only approver identities", () => {
    const { plan, manifest } = readyTarget();
    plan.packs[2].approval = {
      ...approval("editorial_owner", launchPackScopeSha256(plan, plan.packs[2], manifest)),
      approver: "   ",
    };
    expect(auditLaunchContent(plan, manifest).issues.map(({ code }) => code)).toContain(
      "launch_plan_schema",
    );
  });

  it("keeps status non-blocking and release audit blocking for the proposed repository plan", () => {
    const script = path.resolve("scripts/launch-content-audit.mjs");
    const status = spawnSync(process.execPath, [script, "--status"], { encoding: "utf8" });
    const release = spawnSync(process.execPath, [script], { encoding: "utf8" });
    expect(status.status).toBe(0);
    expect(JSON.parse(status.stdout).ready).toBe(false);
    expect(release.status).toBe(1);
    expect(JSON.parse(release.stdout).ready).toBe(false);
  });
});

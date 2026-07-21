import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const idSchema = z.string().regex(/^[a-z][a-z0-9_]*$/u);
const versionSchema = z.string().regex(/^\d+\.\d+\.\d+$/u);
const kindSchema = z.enum([
  "copy",
  "source",
  "localization",
  "visual",
  "explanation",
  "answer",
  "category",
  "sorting_criterion",
  "rename",
  "remove",
]);
const actionSchema = z.enum(["preserve", "replay", "alias", "remove"]);
const decisionSchema = z
  .object({
    decidedBy: z.string().trim().min(1),
    role: z.literal("editorial_owner"),
    approvedAt: z.iso.datetime({ offset: true }),
    scopeSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  })
  .strict();
const correctionSchema = z
  .object({
    id: idSchema,
    kind: kindSchema,
    progressAction: actionSchema,
    fromContentVersion: versionSchema,
    toContentVersion: versionSchema,
    levelId: idSchema,
    previousLevelId: idSchema.nullable(),
    reason: z.string().trim().min(1),
    reportedAt: z.iso.datetime({ offset: true }),
    sourceRefs: z.array(z.string().trim().min(1)).min(1),
    decision: decisionSchema.nullable(),
  })
  .strict();
const ledgerSchema = z
  .object({ schemaVersion: z.literal(1), corrections: z.array(correctionSchema) })
  .strict();

const EXPECTED_ACTION = new Map([
  ["copy", "preserve"],
  ["source", "preserve"],
  ["localization", "preserve"],
  ["visual", "preserve"],
  ["explanation", "preserve"],
  ["answer", "replay"],
  ["category", "replay"],
  ["sorting_criterion", "replay"],
  ["rename", "alias"],
  ["remove", "remove"],
]);

function issue(code, path, message) {
  return { code, path, message };
}

function compareVersions(left, right) {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = leftParts[index] - rightParts[index];
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

export function correctionScopeSha256(correction) {
  const { decision: _decision, ...scope } = correction;
  return createHash("sha256").update(JSON.stringify(scope)).digest("hex");
}

export function auditContentCorrections(ledgerInput, manifest) {
  const parsed = ledgerSchema.safeParse(ledgerInput);
  const emptyPolicy = { levelAliases: {}, removedLevelIds: [], replayAfterContentVersion: {} };
  if (!parsed.success)
    return {
      ready: false,
      policy: emptyPolicy,
      issues: parsed.error.issues.map((entry) =>
        issue("correction_schema", `$.${entry.path.join(".")}`, entry.message),
      ),
    };

  const issues = [];
  const currentLevels = new Set(manifest.packs.flatMap(({ levelIds }) => levelIds));
  const correctionIds = new Set();
  const aliasSources = new Set();
  const aliasEdges = new Map();
  const removedIds = new Set();
  let previousVersion;

  parsed.data.corrections.forEach((correction, index) => {
    const base = `$.corrections.${index}`;
    if (correctionIds.has(correction.id))
      issues.push(issue("duplicate_correction_id", `${base}.id`, `duplicate '${correction.id}'`));
    correctionIds.add(correction.id);

    const expectedAction = EXPECTED_ACTION.get(correction.kind);
    if (correction.progressAction !== expectedAction)
      issues.push(
        issue(
          "invalid_progress_action",
          `${base}.progressAction`,
          `${correction.kind} requires '${expectedAction}'`,
        ),
      );
    if (compareVersions(correction.fromContentVersion, correction.toContentVersion) >= 0)
      issues.push(
        issue("invalid_version_range", `${base}.toContentVersion`, "to version must be newer"),
      );
    if (compareVersions(correction.toContentVersion, manifest.contentVersion) > 0)
      issues.push(
        issue(
          "future_correction",
          `${base}.toContentVersion`,
          "correction is newer than shipped content",
        ),
      );
    if (previousVersion && compareVersions(previousVersion, correction.toContentVersion) > 0)
      issues.push(
        issue("correction_order", `${base}.toContentVersion`, "ledger must be chronological"),
      );
    previousVersion = correction.toContentVersion;

    if (!correction.decision)
      issues.push(
        issue("correction_decision_pending", `${base}.decision`, "human decision is missing"),
      );
    else if (correction.decision.scopeSha256 !== correctionScopeSha256(correction))
      issues.push(
        issue(
          "correction_scope_mismatch",
          `${base}.decision.scopeSha256`,
          "decision does not match correction",
        ),
      );
    else if (Date.parse(correction.decision.approvedAt) < Date.parse(correction.reportedAt))
      issues.push(
        issue(
          "decision_before_report",
          `${base}.decision.approvedAt`,
          "approval cannot predate the report",
        ),
      );

    if (correction.kind === "rename") {
      if (!correction.previousLevelId)
        issues.push(
          issue("missing_previous_level_id", `${base}.previousLevelId`, "rename needs previous ID"),
        );
      else {
        if (aliasSources.has(correction.previousLevelId))
          issues.push(
            issue("duplicate_alias_source", `${base}.previousLevelId`, "alias source is repeated"),
          );
        aliasSources.add(correction.previousLevelId);
        aliasEdges.set(correction.previousLevelId, correction.levelId);
        if (currentLevels.has(correction.previousLevelId))
          issues.push(
            issue(
              "renamed_source_still_shipped",
              `${base}.previousLevelId`,
              "rename source must not remain in the current manifest",
            ),
          );
      }
    } else if (correction.previousLevelId !== null)
      issues.push(
        issue(
          "unexpected_previous_level_id",
          `${base}.previousLevelId`,
          "only rename accepts previous ID",
        ),
      );

    if (correction.kind === "remove") {
      if (currentLevels.has(correction.levelId))
        issues.push(
          issue("removed_level_still_shipped", `${base}.levelId`, "removed level is still shipped"),
        );
      removedIds.add(correction.levelId);
    }
  });

  const firstLifecycleRole = new Map();
  for (const correction of parsed.data.corrections) {
    if (!firstLifecycleRole.has(correction.levelId))
      firstLifecycleRole.set(correction.levelId, correction.kind === "rename" ? "birth" : "use");
    if (correction.previousLevelId && !firstLifecycleRole.has(correction.previousLevelId))
      firstLifecycleRole.set(correction.previousLevelId, "use");
  }
  const lifecycle = new Map();
  for (const [levelId, role] of firstLifecycleRole)
    lifecycle.set(levelId, role === "birth" ? "unborn" : "alive");
  for (const levelId of currentLevels) {
    if (!lifecycle.has(levelId)) lifecycle.set(levelId, "alive");
  }
  const aliveSince = new Map();

  function requireAlive(levelId, correction, index, field) {
    const base = `$.corrections.${index}.${field}`;
    if (lifecycle.get(levelId) !== "alive") {
      issues.push(
        issue(
          "level_not_alive",
          base,
          `'${levelId}' is not alive at ${correction.fromContentVersion}`,
        ),
      );
      return false;
    }
    const bornAt = aliveSince.get(levelId);
    if (bornAt && compareVersions(correction.fromContentVersion, bornAt) < 0) {
      issues.push(
        issue(
          "correction_before_level_birth",
          `${base.replace(`.${field}`, "")}.fromContentVersion`,
          `'${levelId}' becomes live at ${bornAt}`,
        ),
      );
      return false;
    }
    return true;
  }

  parsed.data.corrections.forEach((correction, index) => {
    if (correction.kind === "rename") {
      if (!correction.previousLevelId) return;
      const sourceAlive = requireAlive(
        correction.previousLevelId,
        correction,
        index,
        "previousLevelId",
      );
      if (lifecycle.get(correction.levelId) !== "unborn")
        issues.push(
          issue(
            "rename_target_not_new",
            `$.corrections.${index}.levelId`,
            `'${correction.levelId}' was already alive or removed`,
          ),
        );
      if (sourceAlive && lifecycle.get(correction.levelId) === "unborn") {
        lifecycle.set(correction.previousLevelId, "dead");
        lifecycle.set(correction.levelId, "alive");
        aliveSince.set(correction.levelId, correction.toContentVersion);
      }
      return;
    }
    if (!requireAlive(correction.levelId, correction, index, "levelId")) return;
    if (correction.kind === "remove") lifecycle.set(correction.levelId, "dead");
  });

  for (const levelId of currentLevels) {
    if (lifecycle.get(levelId) !== "alive")
      issues.push(
        issue(
          "current_level_not_alive",
          "$.corrections",
          `current level '${levelId}' is not alive`,
        ),
      );
  }

  for (const source of aliasEdges.keys()) {
    if (removedIds.has(source))
      issues.push(
        issue(
          "conflicting_level_lifecycle",
          "$.corrections",
          `'${source}' is both renamed and removed`,
        ),
      );
  }

  function resolveLifecycle(start) {
    let levelId = start;
    const visited = new Set();
    while (aliasEdges.has(levelId)) {
      if (visited.has(levelId)) return { kind: "cycle", levelId };
      visited.add(levelId);
      levelId = aliasEdges.get(levelId);
    }
    if (removedIds.has(levelId)) return { kind: "removed", levelId };
    if (currentLevels.has(levelId)) return { kind: "current", levelId };
    return { kind: "missing", levelId };
  }

  for (const [index, correction] of parsed.data.corrections.entries()) {
    if (correction.kind === "remove") continue;
    const lifecycle = resolveLifecycle(correction.levelId);
    if (lifecycle.kind === "cycle")
      issues.push(
        issue("alias_cycle", `$.corrections.${index}.levelId`, "rename chain contains a cycle"),
      );
    else if (lifecycle.kind === "missing")
      issues.push(
        issue(
          "correction_level_missing",
          `$.corrections.${index}.levelId`,
          "level has no current or removed lifecycle target",
        ),
      );
  }

  if (issues.length > 0) return { ready: false, policy: emptyPolicy, issues };

  const levelAliases = {};
  for (const source of aliasEdges.keys()) {
    const lifecycle = resolveLifecycle(source);
    levelAliases[source] = lifecycle.levelId;
  }
  const replayAfterContentVersion = {};
  for (const correction of parsed.data.corrections) {
    if (correction.progressAction !== "replay") continue;
    const lifecycle = resolveLifecycle(correction.levelId);
    if (lifecycle.kind !== "current") continue;
    const previousReplayVersion = replayAfterContentVersion[lifecycle.levelId];
    if (
      !previousReplayVersion ||
      compareVersions(previousReplayVersion, correction.toContentVersion) < 0
    )
      replayAfterContentVersion[lifecycle.levelId] = correction.toContentVersion;
  }
  const policy = {
    levelAliases: Object.fromEntries(Object.entries(levelAliases).sort()),
    removedLevelIds: [...removedIds].sort(),
    replayAfterContentVersion: Object.fromEntries(Object.entries(replayAfterContentVersion).sort()),
  };
  return { ready: true, policy, issues: [] };
}

async function run() {
  const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const [ledger, manifest, storedPolicy] = await Promise.all([
    readFile(
      path.join(workspaceRoot, "packages/game-content/editorial/corrections.json"),
      "utf8",
    ).then(JSON.parse),
    readFile(path.join(workspaceRoot, "packages/game-content/content/manifest.json"), "utf8").then(
      JSON.parse,
    ),
    readFile(
      path.join(workspaceRoot, "packages/game-content/content/progress-policy.json"),
      "utf8",
    ).then(JSON.parse),
  ]);
  const result = auditContentCorrections(ledger, manifest);
  if (JSON.stringify(result.policy) !== JSON.stringify(storedPolicy))
    result.issues.push(
      issue(
        "progress_policy_drift",
        "$.progressPolicy",
        "stored policy differs from approved corrections",
      ),
    );
  result.ready = result.issues.length === 0;
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ready) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await run();

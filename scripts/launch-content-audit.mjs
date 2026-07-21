import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const idSchema = z.string().regex(/^[a-z][a-z0-9_]*$/u);
const localeSchema = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/u);
const approvalSchema = z
  .object({
    approver: z.string().trim().min(1),
    role: z.enum(["product_owner", "localization_owner", "editorial_owner"]),
    approvedAt: z.iso.datetime({ offset: true }),
    scopeSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  })
  .strict();

export const launchPlanSchema = z
  .object({
    schemaVersion: z.literal(1),
    decisionStatus: z.enum(["proposed", "approved"]),
    targetPackCount: z.number().int().min(6).max(8),
    levelsPerPack: z.number().int().min(1).max(12),
    requiredThemes: z
      .array(z.enum(["history", "science", "geography", "nature", "culture", "satisfying"]))
      .length(6),
    locales: z.array(localeSchema).length(10),
    packs: z
      .array(
        z
          .object({
            id: idSchema,
            theme: z.enum([
              "history",
              "science",
              "geography",
              "nature",
              "culture",
              "satisfying",
              "optional",
            ]),
            order: z.number().int().nonnegative(),
            status: z.enum([
              "planned",
              "drafting",
              "editorial_review",
              "localization_review",
              "approved",
            ]),
            approval: approvalSchema.nullable(),
          })
          .strict(),
      )
      .min(6)
      .max(8),
    approvals: z
      .object({
        volume: approvalSchema.nullable(),
        localeSet: approvalSchema.nullable(),
      })
      .strict(),
  })
  .strict();

const REQUIRED_LOCALES = ["en", "es", "pt-BR", "de", "fr", "ja", "ko", "ru", "tr", "id"];

function unique(values) {
  return new Set(values).size === values.length;
}

function issue(code, path, message) {
  return { code, path, message };
}

function scopeDigest(scope) {
  return createHash("sha256").update(JSON.stringify(scope)).digest("hex");
}

export function launchVolumeScopeSha256(plan) {
  return scopeDigest({
    targetPackCount: plan.targetPackCount,
    levelsPerPack: plan.levelsPerPack,
    packs: plan.packs.map(({ id, theme, order }) => ({ id, theme, order })),
  });
}

export function launchLocaleScopeSha256(plan) {
  return scopeDigest({ locales: plan.locales });
}

export function launchPackScopeSha256(plan, pack, manifest) {
  const shipped = manifest.packs.find(({ id }) => id === pack.id);
  return scopeDigest({
    id: pack.id,
    theme: pack.theme,
    order: pack.order,
    levelsPerPack: plan.levelsPerPack,
    contentVersion: manifest.contentVersion,
    levelIds: shipped?.levelIds ?? [],
  });
}

export function auditLaunchContent(planInput, manifestInput) {
  const parsed = launchPlanSchema.safeParse(planInput);
  if (!parsed.success) {
    return {
      ready: false,
      issues: parsed.error.issues.map((entry) =>
        issue("launch_plan_schema", `$.${entry.path.join(".")}`, entry.message),
      ),
    };
  }

  const plan = parsed.data;
  const issues = [];
  const packIds = plan.packs.map(({ id }) => id);
  const themes = plan.packs.map(({ theme }) => theme);
  if (plan.packs.length !== plan.targetPackCount)
    issues.push(
      issue("pack_target_mismatch", "$.packs", "pack count differs from targetPackCount"),
    );
  if (!unique(packIds)) issues.push(issue("duplicate_pack", "$.packs", "pack IDs must be unique"));
  if (!unique(plan.locales))
    issues.push(issue("duplicate_locale", "$.locales", "locales must be unique"));
  if (!unique(plan.requiredThemes))
    issues.push(issue("duplicate_theme", "$.requiredThemes", "required themes must be unique"));
  for (const theme of plan.requiredThemes) {
    if (!themes.includes(theme))
      issues.push(issue("missing_theme", "$.packs", `missing required theme '${theme}'`));
  }
  for (const locale of REQUIRED_LOCALES) {
    if (!plan.locales.includes(locale))
      issues.push(issue("missing_launch_locale", "$.locales", `missing launch locale '${locale}'`));
  }
  plan.packs.forEach((pack, index) => {
    if (pack.order !== index)
      issues.push(issue("invalid_pack_order", `$.packs.${index}.order`, `expected order ${index}`));
  });

  if (plan.decisionStatus !== "approved")
    issues.push(
      issue("product_decision_pending", "$.decisionStatus", "launch volume is not approved"),
    );
  if (!plan.approvals.volume)
    issues.push(
      issue("volume_approval_pending", "$.approvals.volume", "product-owner approval is missing"),
    );
  else if (plan.approvals.volume.role !== "product_owner")
    issues.push(
      issue("invalid_volume_approver", "$.approvals.volume.role", "expected product_owner"),
    );
  else if (plan.approvals.volume.scopeSha256 !== launchVolumeScopeSha256(plan))
    issues.push(
      issue(
        "volume_approval_scope_mismatch",
        "$.approvals.volume.scopeSha256",
        "approval does not match launch volume",
      ),
    );
  if (!plan.approvals.localeSet)
    issues.push(
      issue(
        "locale_approval_pending",
        "$.approvals.localeSet",
        "localization-owner approval is missing",
      ),
    );
  else if (plan.approvals.localeSet.role !== "localization_owner")
    issues.push(
      issue("invalid_locale_approver", "$.approvals.localeSet.role", "expected localization_owner"),
    );
  else if (plan.approvals.localeSet.scopeSha256 !== launchLocaleScopeSha256(plan))
    issues.push(
      issue(
        "locale_approval_scope_mismatch",
        "$.approvals.localeSet.scopeSha256",
        "approval does not match locale set",
      ),
    );

  const manifestPackIds = manifestInput.packs.map(({ id }) => id);
  if (!unique(manifestPackIds))
    issues.push(
      issue("duplicate_manifest_pack", "$.manifest.packs", "shipped pack IDs must be unique"),
    );
  if (!unique(manifestInput.supportedLocales))
    issues.push(
      issue(
        "duplicate_manifest_locale",
        "$.manifest.supportedLocales",
        "shipped locales must be unique",
      ),
    );
  manifestInput.packs.forEach((pack, index) => {
    if (pack.order !== index)
      issues.push(
        issue(
          "invalid_manifest_pack_order",
          `$.manifest.packs.${index}.order`,
          `expected order ${index}`,
        ),
      );
  });
  const manifestPacks = new Map(manifestInput.packs.map((pack) => [pack.id, pack]));
  for (const shipped of manifestInput.packs) {
    if (!packIds.includes(shipped.id))
      issues.push(
        issue("unplanned_shipped_pack", "$.manifest.packs", `unexpected '${shipped.id}'`),
      );
  }
  for (const pack of plan.packs) {
    const shipped = manifestPacks.get(pack.id);
    if (!shipped) {
      issues.push(issue("planned_pack_not_shipped", "$.manifest.packs", `missing '${pack.id}'`));
      continue;
    }
    if (shipped.levelIds.length !== plan.levelsPerPack)
      issues.push(
        issue(
          "level_target_mismatch",
          `$.manifest.packs.${pack.id}.levelIds`,
          `expected ${plan.levelsPerPack} levels`,
        ),
      );
    if (shipped.order !== pack.order)
      issues.push(
        issue(
          "manifest_pack_order_mismatch",
          `$.manifest.packs.${pack.id}.order`,
          `expected order ${pack.order}`,
        ),
      );
    if (pack.status !== "approved")
      issues.push(
        issue("pack_approval_pending", `$.packs.${pack.id}.status`, "pack is not approved"),
      );
    else if (!pack.approval)
      issues.push(
        issue(
          "pack_approval_missing",
          `$.packs.${pack.id}.approval`,
          "approved pack needs a human approval",
        ),
      );
    else if (pack.approval.role !== "editorial_owner")
      issues.push(
        issue(
          "invalid_pack_approver",
          `$.packs.${pack.id}.approval.role`,
          "expected editorial_owner",
        ),
      );
    else if (pack.approval.scopeSha256 !== launchPackScopeSha256(plan, pack, manifestInput))
      issues.push(
        issue(
          "pack_approval_scope_mismatch",
          `$.packs.${pack.id}.approval.scopeSha256`,
          "approval does not match pack revision",
        ),
      );
  }
  for (const locale of plan.locales) {
    if (!manifestInput.supportedLocales.includes(locale))
      issues.push(
        issue("locale_not_shipped", "$.manifest.supportedLocales", `missing '${locale}'`),
      );
  }
  for (const locale of manifestInput.supportedLocales) {
    if (!plan.locales.includes(locale))
      issues.push(
        issue("unplanned_shipped_locale", "$.manifest.supportedLocales", `unexpected '${locale}'`),
      );
  }
  if (JSON.stringify(manifestInput.supportedLocales) !== JSON.stringify(plan.locales))
    issues.push(
      issue(
        "manifest_locale_order_mismatch",
        "$.manifest.supportedLocales",
        "locale order must match launch plan",
      ),
    );

  return { ready: issues.length === 0, issues };
}

async function run() {
  const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const [plan, manifest] = await Promise.all([
    readFile(
      path.join(workspaceRoot, "packages/game-content/editorial/launch-plan.json"),
      "utf8",
    ).then(JSON.parse),
    readFile(path.join(workspaceRoot, "packages/game-content/content/manifest.json"), "utf8").then(
      JSON.parse,
    ),
  ]);
  const result = auditLaunchContent(plan, manifest);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ready && !process.argv.includes("--status")) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await run();

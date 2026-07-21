import { createHash } from "node:crypto";
import { lstat, mkdir, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { z } from "zod";

const idSchema = z.string().regex(/^[a-z][a-z0-9_]*$/u);
const shaSchema = z.string().regex(/^[a-f0-9]{64}$/u);

function isNormalizedBelow(value, prefix) {
  if (!value.startsWith(prefix) || path.posix.normalize(value) !== value) return false;
  const relative = value.slice(prefix.length);
  return (
    relative.length > 0 &&
    relative.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..")
  );
}

const derivativeSchema = z
  .object({
    assetId: idSchema,
    sourcePath: z
      .string()
      .regex(/^editorial\/source-assets\/[A-Za-z0-9._/-]+$/u)
      .refine((value) => isNormalizedBelow(value, "editorial/source-assets/")),
    sourceSha256: shaSchema,
    outputPath: z
      .string()
      .regex(/^assets\/[a-z][a-z0-9_/-]*\.webp$/u)
      .refine((value) => isNormalizedBelow(value, "assets/")),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    fit: z.enum(["cover", "contain"]),
    position: z.enum(["centre", "attention", "entropy"]),
    quality: z.number().int().min(1).max(100),
  })
  .strict();

export const assetPipelineSchema = z
  .object({
    schemaVersion: z.literal(1),
    budgets: z
      .object({
        maxAssets: z.number().int().positive(),
        maxSourceBytes: z.number().int().positive(),
        maxTotalSourceBytes: z.number().int().positive(),
        maxOutputBytes: z.number().int().positive(),
        maxTotalOutputBytes: z.number().int().positive(),
        maxDimension: z.number().int().positive().max(4096),
      })
      .strict(),
    derivatives: z.array(derivativeSchema),
  })
  .strict();

function issue(code, pathValue, message) {
  return { code, path: pathValue, message };
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function rightsScopeSha256(rightsEntry) {
  const { scopeSha256: _scopeSha256, ...scope } = rightsEntry;
  return sha256(Buffer.from(JSON.stringify(scope)));
}

function safeResolve(root, relativePath) {
  const absolute = path.resolve(root, relativePath);
  const relative = path.relative(path.resolve(root), absolute);
  return relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
    ? absolute
    : undefined;
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

async function isRealFileInside(root, target) {
  try {
    const [realRoot, realTarget, entry] = await Promise.all([
      realpath(root),
      realpath(target),
      lstat(target),
    ]);
    return !entry.isSymbolicLink() && entry.isFile() && isInside(realRoot, realTarget);
  } catch {
    return false;
  }
}

async function inventoryFiles(root, relative = "") {
  const files = [];
  const links = [];
  if (relative === "") {
    try {
      if ((await lstat(root)).isSymbolicLink()) return { files, links: ["."] };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT")
        return { files, links };
      throw error;
    }
  }
  let entries;
  try {
    entries = await readdir(path.join(root, relative), { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT")
      return { files, links };
    throw error;
  }
  for (const entry of entries) {
    const next = path.posix.join(relative.replaceAll("\\", "/"), entry.name);
    if (entry.isSymbolicLink()) links.push(next);
    else if (entry.isDirectory()) {
      const nested = await inventoryFiles(root, next);
      files.push(...nested.files);
      links.push(...nested.links);
    } else if (entry.isFile()) files.push(next);
  }
  return { files: files.sort(), links: links.sort() };
}

export function assertSinglePage(metadata) {
  if ((metadata.pages ?? 1) !== 1) throw new Error("Animated or multi-page sources are forbidden");
}

export async function deriveAsset(source, derivative) {
  const input = sharp(source, { failOn: "warning", animated: false });
  assertSinglePage(await input.metadata());
  return input
    .autoOrient()
    .resize(derivative.width, derivative.height, {
      fit: derivative.fit,
      position: derivative.position,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .webp({ quality: derivative.quality, effort: 6, smartSubsample: true })
    .toBuffer();
}

function expectedInventory(config) {
  return {
    sources: new Set(
      config.derivatives.map(({ sourcePath }) =>
        sourcePath.slice("editorial/source-assets/".length),
      ),
    ),
    outputs: new Set(
      config.derivatives.map(({ outputPath }) => outputPath.slice("assets/".length)),
    ),
  };
}

export async function buildAssetPipeline({ packageRoot, config: input }) {
  const config = assetPipelineSchema.parse(input);
  const sourceRoot = path.join(packageRoot, "editorial/source-assets");
  const outputRoot = path.join(packageRoot, "content/assets");
  const expected = expectedInventory(config);
  const [sources, outputs] = await Promise.all([
    inventoryFiles(sourceRoot),
    inventoryFiles(outputRoot),
  ]);
  if (sources.links.length > 0 || outputs.links.length > 0)
    throw new Error("Asset pipeline links are forbidden");
  if (sources.files.some((name) => !expected.sources.has(name)))
    throw new Error("Untracked asset source file");
  if (outputs.files.some((name) => !expected.outputs.has(name)))
    throw new Error("Untracked derived asset file");

  for (const derivative of config.derivatives) {
    const sourcePath = safeResolve(packageRoot, derivative.sourcePath);
    const outputPath = safeResolve(path.join(packageRoot, "content"), derivative.outputPath);
    if (!sourcePath || !outputPath)
      throw new Error(`Unsafe asset path for '${derivative.assetId}'`);
    if (!(await isRealFileInside(sourceRoot, sourcePath)))
      throw new Error(`Source escapes its root for '${derivative.assetId}'`);
    const source = await readFile(sourcePath);
    if (sha256(source) !== derivative.sourceSha256)
      throw new Error(`Source hash differs for '${derivative.assetId}'`);
    const output = await deriveAsset(source, derivative);
    await mkdir(path.dirname(outputPath), { recursive: true });
    const [realOutputRoot, outputParent] = await Promise.all([
      realpath(outputRoot),
      realpath(path.dirname(outputPath)),
    ]);
    if (outputParent !== realOutputRoot && !isInside(realOutputRoot, outputParent))
      throw new Error(`Output escapes its root for '${derivative.assetId}'`);
    await writeFile(outputPath, output);
  }
}

export async function auditAssetPipeline({ packageRoot, config: input, manifest, rights }) {
  const parsed = assetPipelineSchema.safeParse(input);
  if (!parsed.success)
    return {
      ready: false,
      issues: parsed.error.issues.map((entry) =>
        issue("asset_pipeline_schema", `$.${entry.path.join(".")}`, entry.message),
      ),
    };

  const config = parsed.data;
  const issues = [];
  const manifestAssets = new Map(manifest.assets.map((asset) => [asset.id, asset]));
  const rightsByAsset = new Map(rights.map((entry) => [entry.assetId, entry]));
  const derivativeIds = config.derivatives.map(({ assetId }) => assetId);
  const outputPaths = config.derivatives.map(({ outputPath }) => outputPath);
  if (manifestAssets.size !== manifest.assets.length)
    issues.push(issue("duplicate_manifest_asset", "$.manifest.assets", "asset IDs must be unique"));
  if (rightsByAsset.size !== rights.length)
    issues.push(issue("duplicate_pipeline_rights", "$.rights", "rights asset IDs must be unique"));
  if (new Set(derivativeIds).size !== derivativeIds.length)
    issues.push(issue("duplicate_derivative", "$.derivatives", "asset IDs must be unique"));
  if (new Set(outputPaths).size !== outputPaths.length)
    issues.push(issue("duplicate_output_path", "$.derivatives", "output paths must be unique"));
  if (config.derivatives.length > config.budgets.maxAssets)
    issues.push(issue("asset_count_budget", "$.derivatives", "asset count exceeds launch budget"));
  for (const asset of manifest.assets) {
    if (!derivativeIds.includes(asset.id))
      issues.push(issue("missing_derivative", "$.derivatives", `missing '${asset.id}'`));
  }
  for (const assetId of derivativeIds) {
    if (!manifestAssets.has(assetId))
      issues.push(issue("unshipped_derivative", "$.derivatives", `unknown '${assetId}'`));
  }

  const expected = expectedInventory(config);
  const expectedProofs = new Set(
    config.derivatives.flatMap(({ assetId }) => {
      const proofRef = rightsByAsset.get(assetId)?.proofRef;
      return typeof proofRef === "string" && isNormalizedBelow(proofRef, "editorial/rights-proofs/")
        ? [proofRef.slice("editorial/rights-proofs/".length)]
        : [];
    }),
  );
  const [sources, outputs, proofs] = await Promise.all([
    inventoryFiles(path.join(packageRoot, "editorial/source-assets")),
    inventoryFiles(path.join(packageRoot, "content/assets")),
    inventoryFiles(path.join(packageRoot, "editorial/rights-proofs")),
  ]);
  for (const [kind, inventory, expectedFiles] of [
    ["source", sources, expected.sources],
    ["output", outputs, expected.outputs],
    ["proof", proofs, expectedProofs],
  ]) {
    for (const link of inventory.links)
      issues.push(issue("asset_pipeline_link", `$.${kind}`, `link '${link}' is forbidden`));
    for (const file of inventory.files) {
      if (!expectedFiles.has(file))
        issues.push(issue("untracked_pipeline_file", `$.${kind}`, `untracked '${file}'`));
    }
  }

  let totalSourceBytes = 0;
  let totalOutputBytes = 0;
  const countedSources = new Set();
  for (const [index, derivative] of config.derivatives.entries()) {
    const base = `$.derivatives.${index}`;
    const asset = manifestAssets.get(derivative.assetId);
    if (!asset) continue;
    if (
      asset.path !== derivative.outputPath ||
      asset.mediaType !== "image/webp" ||
      asset.width !== derivative.width ||
      asset.height !== derivative.height
    )
      issues.push(issue("manifest_derivative_mismatch", base, "manifest output contract differs"));
    if (
      derivative.width > config.budgets.maxDimension ||
      derivative.height > config.budgets.maxDimension
    )
      issues.push(issue("asset_dimension_budget", base, "derived dimensions exceed launch budget"));

    const sourceRoot = path.join(packageRoot, "editorial/source-assets");
    const outputRoot = path.join(packageRoot, "content/assets");
    const sourcePath = safeResolve(packageRoot, derivative.sourcePath);
    const outputPath = safeResolve(path.join(packageRoot, "content"), derivative.outputPath);
    if (!sourcePath || !outputPath) {
      issues.push(issue("unsafe_pipeline_path", base, "source or output escapes its root"));
      continue;
    }
    if (
      !(await isRealFileInside(sourceRoot, sourcePath)) ||
      !(await isRealFileInside(outputRoot, outputPath))
    ) {
      issues.push(issue("asset_pipeline_escape", base, "source or output escapes through a link"));
      continue;
    }
    let source;
    let output;
    try {
      [source, output] = await Promise.all([readFile(sourcePath), readFile(outputPath)]);
    } catch {
      issues.push(issue("missing_pipeline_file", base, "source or derived output is missing"));
      continue;
    }
    if (!countedSources.has(derivative.sourcePath)) {
      totalSourceBytes += source.length;
      countedSources.add(derivative.sourcePath);
    }
    totalOutputBytes += output.length;
    if (source.length > config.budgets.maxSourceBytes)
      issues.push(
        issue("asset_source_budget", `${base}.sourcePath`, "source exceeds per-file budget"),
      );
    if (output.length > config.budgets.maxOutputBytes)
      issues.push(
        issue("asset_output_budget", `${base}.outputPath`, "output exceeds per-file budget"),
      );
    if (sha256(source) !== derivative.sourceSha256)
      issues.push(issue("asset_source_hash", `${base}.sourceSha256`, "source hash differs"));

    const rightsEntry = rightsByAsset.get(derivative.assetId);
    if (!rightsEntry)
      issues.push(issue("missing_pipeline_rights", base, "rights record is missing"));
    else {
      if (rightsEntry.sourceSha256 !== derivative.sourceSha256)
        issues.push(issue("rights_source_mismatch", base, "rights record does not cover source"));
      if (rightsEntry.scopeSha256 !== rightsScopeSha256(rightsEntry))
        issues.push(issue("rights_scope_mismatch", base, "rights approval scope differs"));
      if (!isNormalizedBelow(rightsEntry.proofRef, "editorial/rights-proofs/"))
        issues.push(issue("unsafe_rights_proof", base, "proof must be repository-local"));
      else {
        const proofRoot = path.join(packageRoot, "editorial/rights-proofs");
        const proofPath = safeResolve(packageRoot, rightsEntry.proofRef);
        if (!proofPath || !(await isRealFileInside(proofRoot, proofPath)))
          issues.push(issue("missing_rights_proof", base, "local rights proof is missing"));
        else {
          const proof = await readFile(proofPath);
          if (sha256(proof) !== rightsEntry.proofSha256)
            issues.push(issue("rights_proof_hash", base, "rights proof hash differs"));
        }
      }
    }

    try {
      const expectedOutput = await deriveAsset(source, derivative);
      if (!expectedOutput.equals(output))
        issues.push(
          issue("derived_asset_drift", `${base}.outputPath`, "output is not reproducible"),
        );
    } catch (error) {
      issues.push(issue("asset_derivation_failed", base, String(error)));
    }
  }
  if (totalSourceBytes > config.budgets.maxTotalSourceBytes)
    issues.push(issue("total_source_budget", "$.budgets", "total source bytes exceed budget"));
  if (totalOutputBytes > config.budgets.maxTotalOutputBytes)
    issues.push(issue("total_output_budget", "$.budgets", "total output bytes exceed budget"));
  return { ready: issues.length === 0, issues };
}

async function run() {
  const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const packageRoot = path.join(workspaceRoot, "packages/game-content");
  const [config, manifest, rights] = await Promise.all([
    readFile(path.join(packageRoot, "editorial/asset-pipeline.json"), "utf8").then(JSON.parse),
    readFile(path.join(packageRoot, "content/manifest.json"), "utf8").then(JSON.parse),
    readFile(path.join(packageRoot, "editorial/asset-rights.json"), "utf8").then(JSON.parse),
  ]);
  if (process.argv.includes("--write")) await buildAssetPipeline({ packageRoot, config });
  const result = await auditAssetPipeline({ packageRoot, config, manifest, rights });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ready) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await run();

import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import {
  assertSinglePage,
  auditAssetPipeline,
  buildAssetPipeline,
  deriveAsset,
  rightsScopeSha256,
} from "./content-asset-pipeline.mjs";

const temporaryDirectories: string[] = [];
afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

async function fixture() {
  const packageRoot = await mkdtemp(path.join(tmpdir(), "sortoria-asset-pipeline-"));
  temporaryDirectories.push(packageRoot);
  await Promise.all([
    mkdir(path.join(packageRoot, "editorial/source-assets"), { recursive: true }),
    mkdir(path.join(packageRoot, "editorial/rights-proofs"), { recursive: true }),
    mkdir(path.join(packageRoot, "content/assets"), { recursive: true }),
  ]);
  const source = await sharp({
    create: { width: 96, height: 64, channels: 4, background: "#7257d8" },
  })
    .png()
    .toBuffer();
  const sourceSha256 = createHash("sha256").update(source).digest("hex");
  const proof = Buffer.from("fixture proof");
  const proofSha256 = createHash("sha256").update(proof).digest("hex");
  const derivative = {
    assetId: "fixture_art",
    sourcePath: "editorial/source-assets/fixture.png",
    sourceSha256,
    outputPath: "assets/fixture_art.webp",
    width: 64,
    height: 64,
    fit: "cover",
    position: "centre",
    quality: 82,
  };
  const output = await deriveAsset(source, derivative);
  await Promise.all([
    writeFile(path.join(packageRoot, derivative.sourcePath), source),
    writeFile(path.join(packageRoot, "content", derivative.outputPath), output),
    writeFile(path.join(packageRoot, "editorial/rights-proofs/fixture.txt"), proof),
  ]);
  const config = {
    schemaVersion: 1,
    budgets: {
      maxAssets: 2,
      maxSourceBytes: source.length + 1,
      maxTotalSourceBytes: source.length + 1,
      maxOutputBytes: output.length + 1,
      maxTotalOutputBytes: output.length + 1,
      maxDimension: 128,
    },
    derivatives: [derivative],
  };
  const manifest = {
    assets: [
      {
        id: derivative.assetId,
        path: derivative.outputPath,
        mediaType: "image/webp",
        width: derivative.width,
        height: derivative.height,
      },
    ],
  };
  const rightsEntry = {
    assetId: derivative.assetId,
    authorOrSource: "Fixture author",
    licence: "Fixture licence",
    proofRef: "editorial/rights-proofs/fixture.txt",
    allowedUse: "Tests",
    attribution: "",
    reviewedBy: "Human rights reviewer",
    approvedAt: "2026-07-21T10:00:00+02:00",
    sourceSha256,
    proofSha256,
    scopeSha256: "",
  };
  rightsEntry.scopeSha256 = rightsScopeSha256(rightsEntry);
  const rights = [rightsEntry];
  return { packageRoot, source, output, derivative, config, manifest, rights };
}

describe("content asset pipeline", () => {
  it("derives deterministic WebP bytes and validates exact provenance", async () => {
    const data = await fixture();
    expect(await deriveAsset(data.source, data.derivative)).toEqual(data.output);
    await expect(auditAssetPipeline(data)).resolves.toEqual({ ready: true, issues: [] });
    await unlink(path.join(data.packageRoot, "content", data.derivative.outputPath));
    await buildAssetPipeline(data);
    await expect(auditAssetPipeline(data)).resolves.toEqual({ ready: true, issues: [] });
  });

  it("rejects stale source and rights hashes plus derived-output drift", async () => {
    const data = await fixture();
    const stale = "0".repeat(64);
    data.config.derivatives[0] = { ...data.derivative, sourceSha256: stale };
    data.rights[0] = { ...data.rights[0], sourceSha256: stale };
    await writeFile(
      path.join(data.packageRoot, "content", data.derivative.outputPath),
      Buffer.from("not-webp"),
    );
    const codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toEqual(expect.arrayContaining(["asset_source_hash", "derived_asset_drift"]));
  });

  it("rejects missing rights, mismatched manifest and aggregate budgets", async () => {
    const data = await fixture();
    data.rights = [];
    data.manifest.assets[0] = { ...data.manifest.assets[0], width: 32 };
    data.config.budgets.maxTotalSourceBytes = data.source.length - 1;
    data.config.budgets.maxTotalOutputBytes = data.output.length - 1;
    const codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "missing_pipeline_rights",
        "manifest_derivative_mismatch",
        "total_source_budget",
        "total_output_budget",
      ]),
    );
  });

  it("binds rights approval to source bytes and requires local proof", async () => {
    const data = await fixture();
    data.rights[0].sourceSha256 = "0".repeat(64);
    data.rights[0].scopeSha256 = rightsScopeSha256(data.rights[0]);
    await unlink(path.join(data.packageRoot, data.rights[0].proofRef));
    const codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining(["rights_source_mismatch", "missing_rights_proof"]),
    );
  });

  it("requires the manifest and derivative inventories to match exactly", async () => {
    const data = await fixture();
    data.manifest.assets.push({
      id: "missing_art",
      path: "assets/missing_art.webp",
      mediaType: "image/webp",
      width: 64,
      height: 64,
    });
    data.config.derivatives.push({ ...data.derivative, assetId: "unknown_art" });
    const codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toEqual(expect.arrayContaining(["missing_derivative", "unshipped_derivative"]));
  });

  it("rejects traversal, duplicate output paths and every per-file launch budget", async () => {
    const data = await fixture();
    const traversed = structuredClone(data.config);
    traversed.derivatives[0].sourcePath = "editorial/source-assets/../fixture.png";
    expect((await auditAssetPipeline({ ...data, config: traversed })).issues[0]?.code).toBe(
      "asset_pipeline_schema",
    );

    data.config.derivatives.push({ ...data.derivative, assetId: "second_art" });
    data.manifest.assets.push({ ...data.manifest.assets[0], id: "second_art" });
    data.config.budgets.maxAssets = 1;
    data.config.budgets.maxSourceBytes = data.source.length - 1;
    data.config.budgets.maxOutputBytes = data.output.length - 1;
    data.config.budgets.maxDimension = 32;
    const codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "duplicate_output_path",
        "asset_count_budget",
        "asset_source_budget",
        "asset_output_budget",
        "asset_dimension_budget",
      ]),
    );
  });

  it("rejects untracked files and directory-link escapes", async () => {
    const data = await fixture();
    await writeFile(path.join(data.packageRoot, "content/assets/untracked.webp"), data.output);
    let codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toContain("untracked_pipeline_file");
    await unlink(path.join(data.packageRoot, "content/assets/untracked.webp"));

    const external = path.join(data.packageRoot, "editorial/external-source");
    await mkdir(external, { recursive: true });
    await writeFile(path.join(external, "escape.png"), data.source);
    await unlink(path.join(data.packageRoot, data.derivative.sourcePath));
    await symlink(
      external,
      path.join(data.packageRoot, "editorial/source-assets/link"),
      process.platform === "win32" ? "junction" : "dir",
    );
    data.config.derivatives[0] = {
      ...data.derivative,
      sourcePath: "editorial/source-assets/link/escape.png",
    };
    codes = (await auditAssetPipeline(data)).issues.map(({ code }) => code);
    expect(codes).toEqual(expect.arrayContaining(["asset_pipeline_link", "asset_pipeline_escape"]));
  });

  it("rejects animated or multi-page source metadata", () => {
    expect(() => assertSinglePage({ pages: 2 })).toThrow(/multi-page/u);
  });

  it("counts a shared source once across multiple deterministic derivatives", async () => {
    const data = await fixture();
    const secondDerivative = {
      ...data.derivative,
      assetId: "second_art",
      outputPath: "assets/second_art.webp",
      width: 48,
    };
    const secondOutput = await deriveAsset(data.source, secondDerivative);
    await writeFile(
      path.join(data.packageRoot, "content", secondDerivative.outputPath),
      secondOutput,
    );
    data.config.derivatives.push(secondDerivative);
    data.config.budgets.maxTotalSourceBytes = data.source.length;
    data.config.budgets.maxTotalOutputBytes = data.output.length + secondOutput.length;
    data.manifest.assets.push({
      id: secondDerivative.assetId,
      path: secondDerivative.outputPath,
      mediaType: "image/webp",
      width: secondDerivative.width,
      height: secondDerivative.height,
    });
    const secondRights = { ...data.rights[0], assetId: secondDerivative.assetId, scopeSha256: "" };
    secondRights.scopeSha256 = rightsScopeSha256(secondRights);
    data.rights.push(secondRights);
    await expect(auditAssetPipeline(data)).resolves.toEqual({ ready: true, issues: [] });
  });
});

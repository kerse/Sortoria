import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MAX_ASSET_BYTES, validateAssetFiles } from "./asset-validation.mjs";

const validBundlePath = new URL(
  "../packages/game-content/test/fixtures/valid/bundle.json",
  import.meta.url,
);
const validBundle = JSON.parse(readFileSync(validBundlePath, "utf8"));

describe("filesystem asset validation", () => {
  it("accepts a real file with matching signature and dimensions", async () => {
    await expect(
      validateAssetFiles(fileURLToPath(validBundlePath), validBundle.shipped.manifest.assets),
    ).resolves.toEqual([]);
  });

  it.each([
    {
      name: "missing file",
      asset: {
        id: "missing",
        path: "missing.svg",
        mediaType: "image/svg+xml",
        width: 64,
        height: 64,
      },
      code: "missing_asset_file",
    },
    {
      name: "format mismatch",
      asset: {
        id: "format",
        path: "not-an-image.svg",
        mediaType: "image/svg+xml",
        width: 64,
        height: 64,
      },
      code: "asset_format_mismatch",
    },
    {
      name: "dimension mismatch",
      asset: {
        id: "dimensions",
        path: "wrong-dimensions.svg",
        mediaType: "image/svg+xml",
        width: 64,
        height: 64,
      },
      code: "asset_width_mismatch",
    },
  ])("rejects $name", async ({ asset, code }) => {
    const fixtureBundlePath = new URL("./fixtures/assets/bundle.json", import.meta.url);
    const issues = await validateAssetFiles(fileURLToPath(fixtureBundlePath), [asset]);
    expect(issues.map((issue) => issue.code)).toContain(code);
  });

  it("rejects an asset that exceeds the byte budget", async () => {
    const directory = await mkdtemp(join(tmpdir(), "sortoria-assets-"));
    const bundlePath = join(directory, "bundle.json");
    const assetPath = join(directory, "large.svg");
    try {
      const prefix = Buffer.from('<svg width="64" height="64">');
      await writeFile(assetPath, Buffer.concat([prefix, Buffer.alloc(MAX_ASSET_BYTES)]));
      const issues = await validateAssetFiles(bundlePath, [
        {
          id: "large",
          path: "large.svg",
          mediaType: "image/svg+xml",
          width: 64,
          height: 64,
        },
      ]);
      expect(issues.map((issue) => issue.code)).toContain("asset_file_budget");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { validateContent } from "../packages/game-content/dist/index.js";
import { validateAssetFiles } from "./asset-validation.mjs";
import { loadContentSource } from "./content-source.mjs";

const explicitPath = process.argv[2];
let bundlePath;

let document;
try {
  if (explicitPath) {
    bundlePath = path.resolve(explicitPath);
    document = JSON.parse(await readFile(bundlePath, "utf8"));
  } else {
    const source = await loadContentSource(path.resolve("packages/game-content"));
    bundlePath = source.manifestPath;
    document = source.bundle;
  }
} catch (error) {
  console.error(
    `Cannot read content source${bundlePath ? ` at ${bundlePath}` : ""}: ${String(error)}`,
  );
  process.exit(1);
}

const result = validateContent(document);
if (!result.ok) {
  console.error(`Content validation failed for ${bundlePath}:`);
  for (const issue of result.issues)
    console.error(`${issue.path} [${issue.code}] ${issue.message}`);
  process.exit(1);
}

const assetIssues = await validateAssetFiles(bundlePath, result.bundle.shipped.manifest.assets);
if (assetIssues.length > 0) {
  console.error(`Asset validation failed for ${bundlePath}:`);
  for (const issue of assetIssues) console.error(`${issue.path} [${issue.code}]`);
  process.exit(1);
}

console.log(`Content valid: ${bundlePath}`);
console.log(`Content checksum: ${result.checksum}`);

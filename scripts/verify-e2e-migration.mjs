import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const audit = await readFile(path.join(root, "docs/quality/e2e-migration-audit.md"), "utf8");

async function specFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const location = path.join(directory, entry.name);
      if (entry.isDirectory()) return specFiles(location);
      return entry.isFile() && entry.name.endsWith(".spec.ts") ? [location] : [];
    }),
  );
  return nested.flat();
}

const productionFiles = await specFiles(path.join(root, "apps/sortoria/e2e"));
if (productionFiles.length === 0) throw new Error("No production E2E specs found");
const productionSources = await Promise.all(
  productionFiles.map(async (file) => ({ file, source: await readFile(file, "utf8") })),
);
const prototypeFiles = (await readdir(path.join(root, "prototypes/web-v1/tests")))
  .filter((file) => file.endsWith(".spec.js"))
  .sort();

const missing = prototypeFiles.filter((file) => !audit.includes(`\`${file}\``));
if (missing.length > 0) throw new Error(`E2E migration audit misses: ${missing.join(", ")}`);
for (const { file, source } of productionSources) {
  if (/\btest(?:\.describe)?\.(?:only|skip|fixme)\s*\(/u.test(source))
    throw new Error(`Production E2E contains a focused or skipped test: ${file}`);
}

const waits = productionSources.flatMap(
  ({ source }) => source.match(/page\.waitForTimeout\(/gu) ?? [],
);
const documentedWaits = productionSources.flatMap(
  ({ source }) => source.match(/E2E-01 (?:fault-injection settle|gesture timing)/gu) ?? [],
);
if (waits.length !== documentedWaits.length)
  throw new Error("Every waitForTimeout must document fault injection or gesture timing");

console.log(
  `E2E migration audit valid: ${prototypeFiles.length} prototype suites, ${productionFiles.length} production specs, ${waits.length} documented timing windows.`,
);

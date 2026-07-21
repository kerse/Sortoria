import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const workspaceRoot = process.cwd();
const sourceRoots = new Map([
  [
    "apps/sortoria",
    new Set([
      "@sortoria/design-tokens",
      "@sortoria/design-tokens/tokens.css",
      "@sortoria/game-content",
      "@sortoria/game-contracts",
      "@sortoria/game-core",
      "@capacitor/app",
      "@capacitor/core",
      "@capacitor/haptics",
      "@capacitor/status-bar",
    ]),
  ],
  ["packages/design-tokens", new Set()],
  [
    "packages/game-content",
    new Set(["@noble/hashes/sha2.js", "@noble/hashes/utils.js", "@sortoria/game-contracts", "zod"]),
  ],
  ["packages/game-contracts", new Set()],
  ["packages/game-core", new Set(["@sortoria/game-contracts"])],
]);

const sourceExtensions = new Set([".css", ".cts", ".mts", ".ts", ".tsx"]);
const violations = [];

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return collectFiles(entryPath);
      return sourceExtensions.has(path.extname(entry.name)) ? [entryPath] : [];
    }),
  );
  return nested.flat();
}

function importsFrom(sourceText) {
  const imports = [];
  const importPattern =
    /(?:import|export)\s+(?:type\s+)?(?:[^"'`]*?\s+from\s*)?["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g;

  for (const match of sourceText.matchAll(importPattern)) {
    const specifier = match[1] ?? match[2];
    if (specifier) imports.push({ specifier, position: match.index });
  }
  return imports;
}

function allowed(allowedImports, specifier) {
  if (allowedImports.has(specifier)) return true;
  if (!specifier.startsWith("@sortoria/")) return false;
  return allowedImports.has(specifier.split("/").slice(0, 2).join("/"));
}

for (const [owner, allowedWorkspaceImports] of sourceRoots) {
  const sourceRoot = path.join(workspaceRoot, owner, "src");
  const files = await collectFiles(sourceRoot);

  for (const file of files) {
    const sourceText = await readFile(file, "utf8");

    for (const imported of importsFrom(sourceText)) {
      const line = sourceText.slice(0, imported.position).split(/\r?\n/u).length;
      const relativeFile = path.relative(workspaceRoot, file);
      const { specifier } = imported;

      if (specifier.startsWith("@sortoria/") && !allowed(allowedWorkspaceImports, specifier)) {
        violations.push(`${relativeFile}:${line} cannot import ${specifier}`);
      }

      if (specifier.startsWith("node:") && owner !== "apps/sortoria") {
        violations.push(`${relativeFile}:${line} cannot import Node.js runtime APIs`);
      }

      if (
        !specifier.startsWith(".") &&
        !specifier.startsWith("node:") &&
        !allowed(allowedWorkspaceImports, specifier)
      ) {
        violations.push(`${relativeFile}:${line} dependency is not allowed: ${specifier}`);
      }

      if (path.isAbsolute(specifier)) {
        violations.push(`${relativeFile}:${line} absolute imports are forbidden`);
      }

      if (specifier.startsWith(".")) {
        const resolved = path.resolve(path.dirname(file), specifier);
        if (!resolved.startsWith(`${sourceRoot}${path.sep}`) && resolved !== sourceRoot) {
          violations.push(`${relativeFile}:${line} relative import crosses package boundary`);
        }
      }
    }
  }
}

if (violations.length > 0) {
  console.error(violations.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Package boundaries are valid.");
}

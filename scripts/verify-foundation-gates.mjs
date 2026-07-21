import { spawnSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import process from "node:process";

const require = createRequire(import.meta.url);

function packageBin(packageName, binName) {
  const packagePath = require.resolve(`${packageName}/package.json`);
  const manifest = require(packagePath);
  return path.resolve(path.dirname(packagePath), manifest.bin[binName]);
}

const tscBin = packageBin("typescript", "tsc");
const vitestBin = packageBin("vitest", "vitest");

const negativeChecks = [
  {
    name: "typecheck",
    expectedOutput: "TS2322",
    command: process.execPath,
    args: [
      tscBin,
      "--ignoreConfig",
      "--noEmit",
      "--strict",
      "--lib",
      "ES2024",
      "scripts/fixtures/invalid-type.ts",
    ],
  },
  {
    name: "content validation",
    expectedOutput: "Content validation failed",
    command: process.execPath,
    args: ["scripts/validate-content.mjs", "scripts/fixtures/invalid-content/level.json"],
  },
  {
    name: "unit test",
    expectedOutput: "negative fixture",
    command: process.execPath,
    args: [vitestBin, "run", "--config", "scripts/fixtures/vitest.config.ts"],
  },
];

for (const check of negativeChecks) {
  const result = spawnSync(check.command, check.args, {
    cwd: process.cwd(),
    encoding: "utf8",
    shell: false,
    windowsHide: true,
  });

  if (result.error) throw result.error;
  if (result.status === 0) {
    console.error(`Negative ${check.name} fixture unexpectedly passed.`);
    process.exit(1);
  }
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  if (!output.includes(check.expectedOutput)) {
    console.error(`Negative ${check.name} gate failed for an unexpected reason:\n${output}`);
    process.exit(1);
  }
  console.log(`Negative ${check.name} fixture failed as expected.`);
}

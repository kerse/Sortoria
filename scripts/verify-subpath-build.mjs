import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const distRoot = path.resolve("apps/sortoria/dist");
const htmlFiles = (await readdir(distRoot)).filter((name) => name.endsWith(".html"));
const references = (
  await Promise.all(
    htmlFiles.map(async (name) => {
      const html = await readFile(path.join(distRoot, name), "utf8");
      return [...html.matchAll(/(?:src|href)="([^"]+)"/gu)].map((match) => match[1]);
    }),
  )
).flat();

if (references.length === 0) throw new Error("Production index contains no static references");

for (const reference of references) {
  if (!reference || reference.startsWith("/") || /^[a-z]+:/iu.test(reference))
    throw new Error(`Static reference is not subpath-safe: ${String(reference)}`);
  const deployed = new URL(reference, "https://example.test/sortoria/");
  if (!deployed.pathname.startsWith("/sortoria/"))
    throw new Error(`Static reference escapes deployment subpath: ${reference}`);
  const filePath = path.resolve(distRoot, reference);
  if (!filePath.startsWith(`${distRoot}${path.sep}`))
    throw new Error(`Static reference escapes dist: ${reference}`);
  const file = await stat(filePath);
  if (!file.isFile()) throw new Error(`Static reference is not a file: ${reference}`);
}

console.log(`Subpath build is valid (${references.length} static references).`);

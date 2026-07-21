import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function readJsonDirectory(directory) {
  const names = (await readdir(directory))
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => left.localeCompare(right));
  return Promise.all(names.map((name) => readJson(path.join(directory, name))));
}

export async function loadContentSource(packageRoot) {
  const root = path.resolve(packageRoot);
  const manifestPath = path.join(root, "content", "manifest.json");
  const manifest = await readJson(manifestPath);
  const levels = await readJsonDirectory(path.join(root, "content", "levels"));
  const locales = Object.fromEntries(
    await Promise.all(
      manifest.supportedLocales.map(async (locale) => [
        locale,
        await readJson(path.join(root, "content", "locales", `${locale}.json`)),
      ]),
    ),
  );
  const editorialLevels = await readJsonDirectory(path.join(root, "editorial", "levels"));
  const assetRights = await readJson(path.join(root, "editorial", "asset-rights.json"));
  return {
    bundle: {
      shipped: { manifest, levels, locales },
      editorial: { levels: editorialLevels, assetRights },
    },
    manifestPath,
  };
}

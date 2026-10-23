import type { ContentManifest } from "@sortoria/game-contracts";

// Vite includes manifest artwork in web/native builds with hashed URLs.
const sources = import.meta.glob<string>(
  "../../../../packages/game-content/content/assets/**/*.{png,webp,svg}",
  { eager: true, query: "?url", import: "default" },
);

export function createContentAssetResolver(
  manifest: ContentManifest,
): (id: string) => string | undefined {
  const urls = new Map(
    manifest.assets.map((asset) => [
      asset.id,
      sources[`../../../../packages/game-content/content/${asset.path}`],
    ]),
  );
  return (id) => urls.get(id);
}

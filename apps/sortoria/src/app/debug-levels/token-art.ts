import { TOKEN_ART } from "./token-catalog.js";

const palette = {
  red: ["#de5c60", "#b93f4a", "#ffc3bd"],
  blue: ["#5c88d5", "#3f65b0", "#c0d9ff"],
  yellow: ["#eac267", "#ba8d35", "#fff0b3"],
  mint: ["#7fac99", "#4b7b69", "#cce4d7"],
  cream: ["#fff8e6", "#c5b99a", "#fffef4"],
} as const;
const cache = new Map<string, string>();
function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Exact glyphs and small chip artwork stay crisp without any raster/image-generation dependency. */
export function tokenAsset(id: string): string | undefined {
  const art = TOKEN_ART[id];
  if (!art) return undefined;
  const cached = cache.get(id);
  if (cached) return cached;
  const [fill, edge, shine] = palette[art.color];
  const outline = `fill="url(#paint)" stroke="${edge}" stroke-width="2.5"`;
  const silhouette =
    art.shape === "triangle"
      ? `<path d="M32 5 Q34 5 35 8 L59 52 Q61 57 56 57 H8 Q3 57 5 52 L29 8 Q30 5 32 5Z" ${outline}/>`
      : art.shape === "square"
        ? `<rect x="5" y="5" width="54" height="54" rx="12" ${outline}/>`
        : `<circle cx="32" cy="32" r="26" ${outline}/>`;
  const highlight =
    art.shape === "circle"
      ? `<path d="M15 22 Q22 12 35 13" fill="none" stroke="${shine}" stroke-width="3" stroke-linecap="round" opacity=".75"/>`
      : art.shape === "square"
        ? `<path d="M14 21 V17 Q14 14 18 14 H38" fill="none" stroke="${shine}" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>`
        : `<path d="M15 46 L31 17" fill="none" stroke="${shine}" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>`;
  const glyph = art.glyph
    ? `<text x="32" y="43" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#344f47">${escapeXml(art.glyph)}</text>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><linearGradient id="paint" x2="0" y2="1"><stop stop-color="${fill}"/><stop offset="1" stop-color="${edge}" stop-opacity=".87"/></linearGradient></defs>${silhouette}${highlight}${glyph}</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  cache.set(id, url);
  return url;
}

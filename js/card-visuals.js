const FLAG_SOURCES = Object.freeze({
  france: "fr", germany: "de", serbia: "rs", italy: "it",
  japan: "jp", india: "in", china: "cn", vietnam: "vn",
  egypt: "eg", kenya: "ke", nigeria: "ng", morocco: "ma",
  brazil: "br", argentina: "ar", chile: "cl", peru: "pe",
});

function assetUrl(path) {
  return new URL(path, document.baseURI).href;
}

function renderFlag(cardId) {
  const countryCode = FLAG_SOURCES[cardId];
  if (!countryCode) return "";
  return `<span class="game-card__visual game-card__flag" aria-hidden="true"><img src="${assetUrl(`./assets/flags/${countryCode}.svg`)}" alt=""></span>`;
}

function renderImage(image, className = "") {
  if (!image) return "";
  const mask = image.maskSrc ? `;--card-mask:url('${assetUrl(image.maskSrc)}')` : "";
  if (image.kind === "file") {
    return `<span class="game-card__visual game-card__image ${className}" aria-hidden="true" style="--card-image:url('${assetUrl(image.src)}')${mask}"></span>`;
  }
  const column = image.spriteIndex % 4;
  const row = Math.floor(image.spriteIndex / 4);
  return `<span class="game-card__visual game-card__portrait ${className}" aria-hidden="true" style="--portrait-image:url('${assetUrl(image.src)}');--portrait-column:${column};--portrait-row:${row}${mask}"></span>`;
}

export function renderCardVisual(item) {
  if (item.shape === "flag") return renderFlag(item.id);
  if (item.shape === "portrait") return renderImage(item.image);
  return renderImage(item.image);
}

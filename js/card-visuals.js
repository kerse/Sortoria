const FLAG_ART = {
  france: '<path fill="#1b4f9c" d="M0 0h10v20H0z"/><path fill="#fff" d="M10 0h10v20H10z"/><path fill="#e33445" d="M20 0h10v20H20z"/>',
  germany: '<path fill="#1b1b1b" d="M0 0h30v6.67H0z"/><path fill="#d42b35" d="M0 6.67h30v6.66H0z"/><path fill="#f3c542" d="M0 13.33h30V20H0z"/>',
  serbia: '<path fill="#c6363d" d="M0 0h30v6.67H0z"/><path fill="#194a91" d="M0 6.67h30v6.66H0z"/><path fill="#fff" d="M0 13.33h30V20H0z"/><path fill="#d7b23c" d="M4 5.4l1.6 2.1L4 12 2.4 7.5z"/>',
  italy: '<path fill="#16804a" d="M0 0h10v20H0z"/><path fill="#fff" d="M10 0h10v20H10z"/><path fill="#d93944" d="M20 0h10v20H20z"/>',
  japan: '<path fill="#fff" d="M0 0h30v20H0z"/><circle cx="15" cy="10" r="5.5" fill="#c92638"/>',
  india: '<path fill="#e78132" d="M0 0h30v6.67H0z"/><path fill="#fff" d="M0 6.67h30v6.66H0z"/><path fill="#16834b" d="M0 13.33h30V20H0z"/><circle cx="15" cy="10" r="2.8" fill="none" stroke="#17569b" stroke-width=".7"/><path d="M12.2 10h5.6M15 7.2v5.6M13 8l4 4M17 8l-4 4" stroke="#17569b" stroke-width=".45"/>',
  china: '<path fill="#df2d37" d="M0 0h30v20H0z"/><path fill="#ffd84b" d="m6 3 .8 2.1 2.2.1-1.7 1.4.6 2.1L6 7.5 4.1 8.7l.7-2.1-1.8-1.4 2.2-.1z"/>',
  vietnam: '<path fill="#db2836" d="M0 0h30v20H0z"/><path fill="#ffdf46" d="m15 4 1.5 4.2H21l-3.6 2.6 1.4 4.2-3.8-2.6-3.8 2.6 1.4-4.2L9 8.2h4.5z"/>',
  egypt: '<path fill="#cf3540" d="M0 0h30v6.67H0z"/><path fill="#fff" d="M0 6.67h30v6.66H0z"/><path fill="#171717" d="M0 13.33h30V20H0z"/><path fill="#d4a72b" d="M14 7.6h2v4.8h-2z"/>',
  kenya: '<path fill="#171717" d="M0 0h30v6H0z"/><path fill="#fff" d="M0 6h30v1H0zM0 13h30v1H0z"/><path fill="#ba2c35" d="M0 7h30v6H0z"/><path fill="#15834c" d="M0 14h30v6H0z"/><path fill="#202020" d="M14 5.2h2v9.6h-2z"/><ellipse cx="15" cy="10" rx="2.4" ry="4.2" fill="#bf2f39" stroke="#fff" stroke-width=".5"/>',
  nigeria: '<path fill="#168553" d="M0 0h10v20H0z"/><path fill="#fff" d="M10 0h10v20H10z"/><path fill="#168553" d="M20 0h10v20H20z"/>',
  morocco: '<path fill="#c92f3a" d="M0 0h30v20H0z"/><path fill="none" stroke="#1a784b" stroke-width="1" d="m15 5 1.5 4.4h4.6l-3.7 2.7 1.4 4.4-3.8-2.8-3.8 2.8 1.4-4.4L9 9.4h4.5z"/>',
  brazil: '<path fill="#15935d" d="M0 0h30v20H0z"/><path fill="#f3cf36" d="m15 2 11 8-11 8L4 10z"/><circle cx="15" cy="10" r="4.2" fill="#2458a6"/><path d="M11 8.2c2.7 1.4 5.4 1.4 8 0" stroke="#fff" stroke-width=".65" fill="none"/>',
  argentina: '<path fill="#78b9df" d="M0 0h30v6.67H0z"/><path fill="#fff" d="M0 6.67h30v6.66H0z"/><path fill="#78b9df" d="M0 13.33h30V20H0z"/><circle cx="15" cy="10" r="1.7" fill="#e4b53c"/>',
  chile: '<path fill="#fff" d="M0 0h30v10H0z"/><path fill="#d42f3b" d="M0 10h30v10H0z"/><path fill="#21539d" d="M0 0h10v10H0z"/><path fill="#fff" d="m5 2.1.7 2 2.1.1-1.6 1.3.6 2-1.8-1.2L3.2 7.5l.6-2L2.2 4.2l2.1-.1z"/>',
  peru: '<path fill="#d5323e" d="M0 0h10v20H0z"/><path fill="#fff" d="M10 0h10v20H10z"/><path fill="#d5323e" d="M20 0h10v20H20z"/>',
};

function renderFlag(cardId) {
  const art = FLAG_ART[cardId];
  if (!art) return "";
  return `<span class="game-card__visual game-card__flag" aria-hidden="true"><svg viewBox="0 0 30 20" preserveAspectRatio="none" focusable="false">${art}</svg></span>`;
}

function renderPortrait(image) {
  if (!image) return "";
  if (image.kind === "file") {
    return `<span class="game-card__visual game-card__portrait game-card__image" aria-hidden="true" style="--card-image:url('${image.src}')"></span>`;
  }
  const column = image.spriteIndex % 4;
  const row = Math.floor(image.spriteIndex / 4);
  return `<span class="game-card__visual game-card__portrait" aria-hidden="true" style="--portrait-image:url('${image.src}');--portrait-column:${column};--portrait-row:${row}"></span>`;
}

export function renderCardVisual(item) {
  if (item.shape === "flag") return renderFlag(item.id);
  if (item.shape === "portrait") return renderPortrait(item.image);
  if (item.image?.kind === "file") return `<span class="game-card__visual game-card__image" aria-hidden="true" style="--card-image:url('${item.image.src}')"></span>`;
  return "";
}

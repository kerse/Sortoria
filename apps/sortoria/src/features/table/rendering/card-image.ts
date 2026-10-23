import {
  clearCardAlphaShape,
  extractAlphaShape,
  setCardAlphaShape,
  type AlphaShape,
} from "./alpha-shape.js";

const SVG = "http://www.w3.org/2000/svg";
let nextClip = 0;
type Loaded = Readonly<{ source: string; shape: AlphaShape; clip: string; ratio: number }>;

/** Renderer-owned cache: decode each asset once, retain clip definitions until renderer disposal. */
export function createCardImageRegistry(document: Document, mount: HTMLElement) {
  const definitions = document.createElementNS(SVG, "svg");
  definitions.setAttribute("width", "0");
  definitions.setAttribute("height", "0");
  definitions.setAttribute("aria-hidden", "true");
  definitions.style.position = "absolute";
  definitions.style.pointerEvents = "none";
  mount.append(definitions);
  const cache = new Map<string, Promise<Loaded | null>>();
  const requested = new WeakMap<HTMLElement, string>();
  const waiting = new Map<HTMLElement, MutationObserver>();
  let disposed = false;
  const whenIdle = (card: HTMLElement, key: string, apply: () => void): void => {
    if (disposed || requested.get(card) !== key) return;
    waiting.get(card)?.disconnect();
    waiting.delete(card);
    if (card.dataset.shapeLocked !== "true") {
      apply();
      return;
    }
    const Observer = document.defaultView?.MutationObserver;
    if (!Observer) return;
    const observer = new Observer(() => {
      if (card.dataset.shapeLocked === "true") return;
      observer.disconnect();
      waiting.delete(card);
      apply();
    });
    waiting.set(card, observer);
    observer.observe(card, { attributes: true, attributeFilter: ["data-shape-locked"] });
  };
  const load = (source: string): Promise<Loaded | null> => {
    const existing = cache.get(source);
    if (existing) return existing;
    const pending = new Promise<Loaded | null>((resolve) => {
      const image = document.createElement("img");
      image.crossOrigin = "anonymous";
      image.onerror = () => resolve(null);
      image.onload = () => {
        if (disposed || !image.naturalWidth || !image.naturalHeight) {
          resolve(null);
          return;
        }
        try {
          const ratio = image.naturalWidth / image.naturalHeight;
          const scale = Math.min(1, 192 / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) {
            resolve(null);
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const shape = extractAlphaShape(
            context.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          );
          if (!shape) {
            resolve(null);
            return;
          }
          const clip = `card-alpha-${++nextClip}`;
          const clipPath = document.createElementNS(SVG, "clipPath");
          clipPath.id = clip;
          clipPath.setAttribute("clipPathUnits", "objectBoundingBox");
          const path = document.createElementNS(SVG, "path");
          path.setAttribute("d", shape.path);
          clipPath.append(path);
          definitions.append(clipPath);
          resolve({ source, shape, clip, ratio });
        } catch {
          // Missing CORS permission, unreadable data or decode failures retain the accessible text card.
          resolve(null);
        }
      };
      image.src = source;
    });
    cache.set(source, pending);
    return pending;
  };
  const reset = (card: HTMLElement): void => {
    clearCardAlphaShape(card);
    delete card.dataset.imageReady;
    delete card.dataset.imageState;
    card.style.removeProperty("--card-image-ratio");
    card.style.removeProperty("width");
    card.style.removeProperty("height");
    card.querySelector(".table-card__image")?.remove();
  };
  return {
    update(
      card: HTMLElement,
      source: string | undefined,
      cutout: boolean,
      onReady: () => void,
    ): void {
      const key = source ? `${cutout ? "cutout" : "image"}:${source}` : "";
      if (requested.get(card) === key) return;
      requested.set(card, key);
      reset(card);
      if (!source) return;
      card.dataset.imageState = "loading";
      void load(source).then((loaded) =>
        whenIdle(card, key, () => {
          if (disposed || requested.get(card) !== key) return;
          if (!loaded) {
            card.dataset.imageState = "error";
            return;
          }
          const image = document.createElement("img");
          image.className = "table-card__image";
          image.src = loaded.source;
          image.alt = "";
          image.draggable = false;
          image.setAttribute("aria-hidden", "true");
          if (cutout) {
            image.style.clipPath = `url("#${loaded.clip}")`;
            setCardAlphaShape(card, loaded.shape);
          }
          card.prepend(image);
          card.dataset.imageReady = cutout ? "cutout" : "image";
          card.dataset.imageState = "ready";
          card.style.setProperty("--card-image-ratio", String(loaded.ratio));
          onReady();
        }),
      );
    },
    release(card: HTMLElement): void {
      waiting.get(card)?.disconnect();
      waiting.delete(card);
      requested.delete(card);
      reset(card);
    },
    dispose(): void {
      disposed = true;
      for (const observer of waiting.values()) observer.disconnect();
      waiting.clear();
      cache.clear();
      definitions.remove();
    },
  };
}

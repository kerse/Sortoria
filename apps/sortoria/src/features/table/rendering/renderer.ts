import { createCardImageRegistry } from "./card-image.js";
import type { CardDefinition, CategoryDefinition } from "@sortoria/game-contracts";
import type { CardSessionState } from "@sortoria/game-core";
import {
  logicalPlacementProperties,
  projectPlacement,
  resolveSurfacePlacementArea,
} from "./geometry.js";
import type { TableRenderer, TableRendererModel } from "./types.js";

type ContainerView = Readonly<{
  root: HTMLElement;
  heading: HTMLElement;
  cards: HTMLElement;
}>;

function clear(element: Element): void {
  while (element.firstChild) element.firstChild.remove();
}

function setText(element: HTMLElement, value: string): void {
  if (element.textContent !== value) element.textContent = value;
}

function createContainer(document: Document, id: string, kind: "tray" | "zone"): ContainerView {
  const root = document.createElement("section");
  root.className = `table-container table-container--${kind}`;
  root.dataset.containerId = id;
  const heading = document.createElement("h2");
  heading.className = "table-container__heading";
  const cards = document.createElement("div");
  cards.className = "table-container__cards";
  cards.dataset.cardsFor = id;
  cards.append(heading);
  root.append(cards);
  return { root, heading, cards };
}

function updateCard(
  element: HTMLButtonElement,
  definition: CardDefinition,
  state: CardSessionState,
  model: TableRendererModel,
): void {
  const label = model.localize(definition.titleKey);
  let labelElement = element.querySelector<HTMLElement>(".table-card__label");
  let feedbackElement = element.querySelector<HTMLElement>(".table-card__feedback");
  if (!labelElement || !feedbackElement) {
    labelElement = element.ownerDocument.createElement("span");
    labelElement.className = "table-card__label";
    feedbackElement = element.ownerDocument.createElement("span");
    feedbackElement.className = "table-card__feedback";
    element.append(labelElement, feedbackElement);
  }
  setText(labelElement, label);
  const accessibleLabel = model.localize(definition.accessibilityKey ?? definition.titleKey);
  const incorrect = model.session.feedback[definition.id] === "incorrect";
  const containerLabel =
    state.placement.containerId === model.session.layoutProfile.initialContainerId
      ? model.copy.trayLabel
      : model.localize(
          model.level.categories.find(({ id }) => id === state.placement.containerId)?.titleKey ??
            definition.titleKey,
        );
  feedbackElement.hidden = !incorrect;
  setText(feedbackElement, incorrect ? `⚠ ${model.copy.incorrectLabel}` : "");
  element.setAttribute(
    "aria-label",
    [
      accessibleLabel,
      containerLabel,
      incorrect ? model.copy.incorrectLabel : undefined,
      model.copy.moveActionLabel,
    ]
      .filter((part) => part !== undefined)
      .join(". "),
  );
  if (model.copy.moveActionLabel) element.setAttribute("aria-haspopup", "dialog");
  else element.removeAttribute("aria-haspopup");
  if (incorrect) element.setAttribute("aria-invalid", "true");
  else element.removeAttribute("aria-invalid");
  element.dataset.cardId = definition.id;
  element.draggable = false;
  element.dataset.shape = definition.visual?.shape ?? "rectangle";
  element.dataset.feedback = incorrect ? "incorrect" : "none";
  element.dataset.logicalX = String(state.placement.x);
  element.dataset.logicalY = String(state.placement.y);
  const properties = logicalPlacementProperties(state.placement, state.rotation);
  element.style.setProperty("--logical-x", properties["--logical-x"]);
  element.style.setProperty("--logical-y", properties["--logical-y"]);
  element.style.setProperty("--card-rotation", properties["--card-rotation"]);
  element.style.setProperty("--card-z", properties.zIndex);
}

function categoryOrder(left: CategoryDefinition, right: CategoryDefinition): number {
  if (left.order !== right.order) return left.order - right.order;
  return left.id.localeCompare(right.id);
}

class DomTableRenderer implements TableRenderer {
  readonly #document: Document;
  readonly #mount: HTMLElement;
  readonly #table: HTMLElement;
  readonly #title: HTMLElement;
  readonly #containersRoot: HTMLElement;
  readonly #cards = new Map<string, HTMLButtonElement>();
  readonly #containers = new Map<string, ContainerView>();
  readonly #resizeObserver: ResizeObserver | undefined;
  readonly #images: ReturnType<typeof createCardImageRegistry>;
  #disposed = false;

  constructor(document: Document, mount: HTMLElement) {
    this.#document = document;
    this.#mount = mount;
    this.#table = document.createElement("section");
    this.#table.className = "tabletop";
    this.#table.dataset.testid = "tabletop";
    this.#title = document.createElement("h1");
    this.#title.className = "tabletop__title";
    this.#containersRoot = document.createElement("div");
    this.#containersRoot.className = "tabletop__containers";
    this.#table.append(this.#title, this.#containersRoot);
    const ResizeObserverConstructor = document.defaultView?.ResizeObserver;
    this.#resizeObserver = ResizeObserverConstructor
      ? new ResizeObserverConstructor((entries) => {
          for (const entry of entries) {
            const target = entry.target as HTMLElement;
            if (!target.isConnected) continue;
            target.dataset.resizeObserved = "true";
            this.#projectSurface(target);
          }
        })
      : undefined;
    clear(mount);
    mount.append(this.#table);
    this.#images = createCardImageRegistry(document, this.#table);
  }

  update(model: TableRendererModel): void {
    if (this.#disposed) throw new Error("Cannot update a disposed table renderer");
    if (model.session.levelId !== model.level.id)
      throw new RangeError("Renderer level and session must match");
    const activeElement = this.#document.activeElement;
    const focusedCardId =
      activeElement instanceof HTMLElement ? activeElement.dataset.cardId : undefined;
    this.#table.setAttribute("aria-label", model.copy.tableLabel);
    this.#table.dataset.zoneCount = String(model.level.categories.length);
    this.#containersRoot.style.setProperty(
      "--table-zone-count",
      String(model.level.categories.length),
    );
    setText(this.#title, model.localize(model.level.titleKey));

    const containerModels = [
      ...[...model.level.categories].sort(categoryOrder).map((category) => ({
        id: category.id,
        label: model.localize(category.titleKey),
        kind: "zone" as const,
      })),
      {
        id: model.session.layoutProfile.initialContainerId,
        label: model.copy.trayLabel,
        kind: "tray" as const,
      },
    ];
    const expectedContainers = new Set(containerModels.map(({ id }) => id));
    for (const [id, view] of this.#containers) {
      if (expectedContainers.has(id)) continue;
      this.#resizeObserver?.unobserve(view.cards);
      view.root.remove();
      this.#containers.delete(id);
    }
    for (const [index, container] of containerModels.entries()) {
      let view = this.#containers.get(container.id);
      if (!view) {
        view = createContainer(this.#document, container.id, container.kind);
        this.#containers.set(container.id, view);
        this.#resizeObserver?.observe(view.cards);
      }
      setText(view.heading, container.label);
      const existing = this.#containersRoot.children[index] ?? null;
      if (existing !== view.root) this.#containersRoot.insertBefore(view.root, existing);
    }

    const expectedCards = new Set(model.level.cards.map(({ id }) => id));
    for (const [id, card] of this.#cards) {
      if (expectedCards.has(id)) continue;
      this.#images.release(card);
      card.remove();
      this.#cards.delete(id);
    }
    const changed = new Map<HTMLElement, HTMLElement[]>();
    for (const definition of model.level.cards) {
      const state = model.session.cards[definition.id];
      if (!state) throw new RangeError(`Missing session card: ${definition.id}`);
      const destination = this.#containers.get(state.placement.containerId);
      if (!destination)
        throw new RangeError(`Unknown renderer container: ${state.placement.containerId}`);
      let card = this.#cards.get(definition.id);
      if (!card) {
        card = this.#document.createElement("button");
        card.type = "button";
        card.className = "table-card";
        this.#cards.set(definition.id, card);
      }
      const placementChanged =
        card.parentElement !== destination.cards ||
        card.dataset.logicalX !== String(state.placement.x) ||
        card.dataset.logicalY !== String(state.placement.y) ||
        card.dataset.shape !== (definition.visual?.shape ?? "rectangle");
      updateCard(card, definition, state, model);
      this.#images.update(
        card,
        definition.visual ? model.resolveAsset?.(definition.visual.assetId) : undefined,
        definition.visual?.shape === "cutout",
        () => {
          const surface = card.parentElement;
          if (surface && card.isConnected) this.#projectSurface(surface);
        },
      );
      if (card.parentElement !== destination.cards) destination.cards.append(card);
      if (placementChanged) {
        const cards = changed.get(destination.cards) ?? [];
        cards.push(card);
        changed.set(destination.cards, cards);
      }
    }
    if (focusedCardId) this.#cards.get(focusedCardId)?.focus({ preventScroll: true });
    for (const [surface, cards] of changed) this.#projectSurface(surface, cards);
  }

  #projectSurface(
    surface: HTMLElement,
    cards: Iterable<HTMLElement> = surface.querySelectorAll<HTMLElement>("[data-card-id]"),
  ): void {
    const view = this.#document.defaultView;
    if (!view) return;
    const areas = new Map<string, ReturnType<typeof resolveSurfacePlacementArea>>();
    // Finish geometry reads before position writes to avoid repeated synchronous layout.
    const cardList = [...cards];
    // Preserve source aspect ratio even when a field is too small for the preferred card size.
    const imageSizes = cardList
      .filter((card) => card.dataset.imageReady === "cutout")
      .map((card) => {
        const ratio = Number(card.style.getPropertyValue("--card-image-ratio")) || 1;
        const style = view.getComputedStyle(card);
        const preferred =
          Number.parseFloat(style.getPropertyValue("--cutout-width")) ||
          Math.min(192, Math.max(96, view.innerWidth * 0.28));
        const area = resolveSurfacePlacementArea(surface, { width: 0, height: 0 });
        const width = Math.max(1, Math.min(preferred, area.width, area.height * ratio));
        return { card, width, height: width / ratio };
      });
    for (const { card, width, height } of imageSizes) {
      card.style.width = `${width}px`;
      card.style.height = `${height}px`;
    }
    const positions = cardList.map((card) => {
      const size = { width: card.offsetWidth, height: card.offsetHeight };
      const key = `${size.width}:${size.height}`;
      const area = areas.get(key) ?? resolveSurfacePlacementArea(surface, size);
      areas.set(key, area);
      const x = Number(card.dataset.logicalX);
      const y = Number(card.dataset.logicalY);
      const z = Number(card.style.getPropertyValue("--card-z"));
      const projected = projectPlacement(
        { containerId: surface.dataset.cardsFor ?? "", x, y, z },
        area,
        size,
      );
      return {
        card,
        left: `${area.left + projected.left}px`,
        top: `${area.top + projected.top}px`,
      };
    });
    for (const { card, left, top } of positions) {
      if (card.style.left !== left) card.style.left = left;
      if (card.style.top !== top) card.style.top = top;
    }
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#images.dispose();
    this.#cards.clear();
    this.#containers.clear();
    this.#resizeObserver?.disconnect();
    this.#table.remove();
    if (this.#mount.classList.contains("table-renderer-host"))
      this.#mount.classList.remove("table-renderer-host");
  }
}

export function createTableRenderer(document: Document, mount: HTMLElement): TableRenderer {
  mount.classList.add("table-renderer-host");
  return new DomTableRenderer(document, mount);
}

import { foundationToken } from "@sortoria/design-tokens";
import type {
  AppHost,
  AppShellModel,
  AppTheme,
  ErrorPort,
  LocalePort,
  ThemePort,
} from "./types.js";

function clear(element: Element): void {
  while (element.firstChild) element.firstChild.remove();
}

export class BrowserAppHost implements AppHost {
  readonly #document: Document;
  readonly #root: HTMLElement;

  constructor(document: Document, root: HTMLElement) {
    this.#document = document;
    this.#root = root;
  }

  applyBootstrap(locale: string, theme: AppTheme): void {
    this.#document.documentElement.lang = locale;
    this.#document.documentElement.dataset.theme = theme;
    this.#document.documentElement.style.colorScheme = theme;
  }

  renderShell(model: AppShellModel): void {
    clear(this.#root);
    this.#root.className = "app-shell";
    const heading = this.#document.createElement("h1");
    heading.textContent = model.title;
    const status = this.#document.createElement("p");
    status.textContent = `${foundationToken}: ${model.status}`;
    this.#root.append(heading, status);
  }

  renderFallback(message: string): void {
    clear(this.#root);
    this.#root.className = "app-fallback";
    this.#root.setAttribute("role", "alert");
    this.#root.textContent = message;
  }
}

export function browserLocalePort(navigator: Navigator): LocalePort {
  return { preferredLocales: () => navigator.languages };
}

export function browserThemePort(window: Window): ThemePort {
  return {
    preferredTheme: () =>
      window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  };
}

export const consoleErrorPort: ErrorPort = {
  report: (error) => console.error("Sortoria boot failure", error),
};

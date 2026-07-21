import { BrowserAppHost, browserLocalePort, browserThemePort } from "./browser-host.js";
import { reportSafely, startApplication } from "./bootstrap.js";
import type { AppBootResult, ErrorPort } from "./types.js";

export type BrowserEnvironment = Readonly<{
  document: Document;
  navigator: Navigator;
  window: Window;
  errors: ErrorPort;
}>;

function renderDocumentFallback(document: Document, message: string): void {
  const fallback = document.createElement("main");
  fallback.id = "app";
  fallback.className = "app-fallback";
  fallback.setAttribute("role", "alert");
  fallback.textContent = message;
  document.body.append(fallback);
}

export function startBrowserApplication(environment: BrowserEnvironment): AppBootResult {
  const { document, errors } = environment;
  try {
    const root = document.querySelector<HTMLElement>("#app");
    if (!root) throw new Error("Missing #app mount point");
    return startApplication({
      host: new BrowserAppHost(document, root),
      locale: browserLocalePort(environment.navigator),
      theme: browserThemePort(environment.window),
      errors,
    });
  } catch (error) {
    reportSafely(errors, error);
    try {
      renderDocumentFallback(document, "Sortoria could not start. Please reload the app.");
    } catch (fallbackError) {
      reportSafely(errors, fallbackError);
    }
    return { ok: false, error };
  }
}

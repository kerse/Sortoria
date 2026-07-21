import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./config.js";
import type { AppBootResult, AppPorts } from "./types.js";

export function reportSafely(ports: AppPorts["errors"], error: unknown): void {
  try {
    ports.report(error);
  } catch {
    // Error reporting must never prevent the user-facing fallback.
  }
}

export function resolveLocale(preferred: readonly string[]): string {
  for (const candidate of preferred) {
    const normalized = candidate.trim().toLowerCase();
    const exact = SUPPORTED_LOCALES.find((locale) => locale === normalized);
    if (exact) return exact;
    const language = normalized.split("-")[0];
    const base = SUPPORTED_LOCALES.find((locale) => locale === language);
    if (base) return base;
  }
  return DEFAULT_LOCALE;
}

export function startApplication(ports: AppPorts): AppBootResult {
  try {
    const locale = resolveLocale(ports.locale.preferredLocales());
    const theme = ports.theme.preferredTheme();
    ports.host.applyBootstrap(locale, theme);
    ports.host.renderShell({
      locale,
      theme,
      title: "Sortoria",
      status: "Production shell ready",
    });
    return { ok: true, locale, theme };
  } catch (error) {
    reportSafely(ports.errors, error);
    try {
      ports.host.renderFallback("Sortoria could not start. Please reload the app.");
    } catch (fallbackError) {
      reportSafely(ports.errors, fallbackError);
    }
    return { ok: false, error };
  }
}

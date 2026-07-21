import { describe, expect, it, vi } from "vitest";
import { resolveLocale, startApplication } from "../src/app/bootstrap.js";
import { startBrowserApplication } from "../src/app/composition.js";
import { APP_BASE } from "../src/app/config.js";
import type { AppHost, AppShellModel, AppTheme } from "../src/app/types.js";

class TestHost implements AppHost {
  bootstrap?: Readonly<{ locale: string; theme: AppTheme }>;
  model?: AppShellModel;
  fallback?: string;
  throwOnRender = false;
  throwOnFallback = false;

  applyBootstrap(locale: string, theme: AppTheme): void {
    this.bootstrap = { locale, theme };
  }

  renderShell(model: AppShellModel): void {
    if (this.throwOnRender) throw new Error("render failed");
    this.model = model;
  }

  renderFallback(message: string): void {
    if (this.throwOnFallback) throw new Error("fallback failed");
    this.fallback = message;
  }
}

describe("application bootstrap", () => {
  it("boots through injected ports and resolves locale/theme", () => {
    const host = new TestHost();
    const report = vi.fn();
    expect(
      startApplication({
        host,
        locale: { preferredLocales: () => ["fr-FR", "en-US"] },
        theme: { preferredTheme: () => "dark" },
        errors: { report },
      }),
    ).toEqual({ ok: true, locale: "en", theme: "dark" });
    expect(host.bootstrap).toEqual({ locale: "en", theme: "dark" });
    expect(host.model).toEqual({
      locale: "en",
      theme: "dark",
      title: "Sortoria",
      status: "Production shell ready",
    });
    expect(report).not.toHaveBeenCalled();
  });

  it("falls back to the default locale for unsupported preferences", () => {
    expect(resolveLocale(["sr-Latn", "invalid"])).toBe("en");
  });

  it("renders a safe fallback and reports boot errors", () => {
    const host = new TestHost();
    host.throwOnRender = true;
    const report = vi.fn();
    const result = startApplication({
      host,
      locale: { preferredLocales: () => ["en"] },
      theme: { preferredTheme: () => "light" },
      errors: { report },
    });
    expect(result.ok).toBe(false);
    expect(host.fallback).toBe("Sortoria could not start. Please reload the app.");
    expect(report).toHaveBeenCalledOnce();
  });

  it("renders fallback even when the injected error reporter throws", () => {
    const host = new TestHost();
    host.throwOnRender = true;
    const report = vi.fn(() => {
      throw new Error("report failed");
    });
    expect(() =>
      startApplication({
        host,
        locale: { preferredLocales: () => ["en"] },
        theme: { preferredTheme: () => "light" },
        errors: { report },
      }),
    ).not.toThrow();
    expect(host.fallback).toBe("Sortoria could not start. Please reload the app.");
  });

  it("contains both reporter and fallback failures", () => {
    const host = new TestHost();
    host.throwOnRender = true;
    host.throwOnFallback = true;
    const report = vi.fn(() => {
      throw new Error("report failed");
    });
    const result = startApplication({
      host,
      locale: { preferredLocales: () => ["en"] },
      theme: { preferredTheme: () => "light" },
      errors: { report },
    });
    expect(result.ok).toBe(false);
    expect(report).toHaveBeenCalledTimes(2);
  });

  it("creates a document-level fallback when the mount point is absent", () => {
    const fallback = {
      id: "",
      className: "",
      textContent: "",
      setAttribute: vi.fn(),
    };
    const append = vi.fn();
    const document = {
      querySelector: () => null,
      createElement: () => fallback,
      body: { append },
    } as unknown as Document;
    const report = vi.fn();
    const result = startBrowserApplication({
      document,
      navigator: {} as Navigator,
      window: {} as Window,
      errors: { report },
    });
    expect(result.ok).toBe(false);
    expect(report).toHaveBeenCalledOnce();
    expect(fallback).toEqual(
      expect.objectContaining({
        id: "app",
        className: "app-fallback",
        textContent: "Sortoria could not start. Please reload the app.",
      }),
    );
    expect(fallback.setAttribute).toHaveBeenCalledWith("role", "alert");
    expect(append).toHaveBeenCalledWith(fallback);
  });

  it("resolves static assets below a non-root deployment path", () => {
    expect(new URL(`${APP_BASE}assets/app.js`, "https://example.test/sortoria/").pathname).toBe(
      "/sortoria/assets/app.js",
    );
  });
});

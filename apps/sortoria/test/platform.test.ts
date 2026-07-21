import { decodeSettings } from "@sortoria/game-core";
import { describe, expect, it, vi } from "vitest";
import { loadWithMemoryFallback } from "../src/platform/persistence.js";
import type { LifecycleState } from "../src/platform/ports/index.js";
import { bindStableStatePersistence } from "../src/platform/stable-state.js";
import {
  createBrowserLifecyclePort,
  createBrowserProgressStore,
  noOpAudioPort,
  noOpHapticsPort,
  noOpTelemetryPort,
} from "../src/platform/web/index.js";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  failGet?: Error;
  failSet?: Error;

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    if (this.failGet) throw this.failGet;
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failSet) throw this.failSet;
    this.values.set(key, value);
  }
}

class LifecycleDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";
}

class LifecycleWindow extends EventTarget {}

function namedError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

describe("browser progress store", () => {
  it("writes primary and backup through a recoverable pending record", async () => {
    const storage = new MemoryStorage();
    storage.setItem("unowned", "keep");
    const store = createBrowserProgressStore(storage, "test.progress");
    await expect(store.save({ schemaVersion: 3, bestResults: { first: 2 } })).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    await expect(store.save({ schemaVersion: 3, bestResults: { first: 1 } })).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    await expect(store.load()).resolves.toEqual({
      ok: true,
      value: {
        primary: { status: "value", value: { schemaVersion: 3, bestResults: { first: 1 } } },
        backup: { status: "value", value: { schemaVersion: 3, bestResults: { first: 2 } } },
      },
    });
    expect(storage.getItem("test.progress.pending")).toBeNull();
    await store.clear();
    expect(storage.getItem("unowned")).toBe("keep");
    expect(storage.getItem("test.progress.primary")).toBeNull();
  });

  it("recovers a complete interrupted first write when primary is absent", async () => {
    const storage = new MemoryStorage();
    storage.setItem("test.progress.pending", JSON.stringify({ schemaVersion: 3, recovered: true }));
    const store = createBrowserProgressStore(storage, "test.progress");
    await expect(store.load()).resolves.toEqual({
      ok: true,
      value: {
        primary: { status: "value", value: { schemaVersion: 3, recovered: true } },
        backup: { status: "empty" },
      },
    });
    expect(storage.getItem("test.progress.pending")).toBeNull();
    expect(storage.getItem("test.progress.primary")).toBe(
      JSON.stringify({ schemaVersion: 3, recovered: true }),
    );
    await expect(createBrowserProgressStore(storage, "test.progress").load()).resolves.toEqual({
      ok: true,
      value: {
        primary: { status: "value", value: { schemaVersion: 3, recovered: true } },
        backup: { status: "empty" },
      },
    });
  });

  it("keeps the last committed primary across every later interrupted-save window", async () => {
    const cases = [
      {
        name: "pending-before-backup",
        primary: { revision: 1 },
        backup: { revision: 0 },
        pending: { revision: 2 },
      },
      {
        name: "backup-written-before-primary",
        primary: { revision: 1 },
        backup: { revision: 1 },
        pending: { revision: 2 },
      },
      {
        name: "primary-written-before-cleanup",
        primary: { revision: 2 },
        backup: { revision: 1 },
        pending: { revision: 2 },
      },
    ] as const;
    for (const fixture of cases) {
      const storage = new MemoryStorage();
      const namespace = `test.${fixture.name}`;
      storage.setItem(`${namespace}.primary`, JSON.stringify(fixture.primary));
      storage.setItem(`${namespace}.backup`, JSON.stringify(fixture.backup));
      storage.setItem(`${namespace}.pending`, JSON.stringify(fixture.pending));
      const loaded = await createBrowserProgressStore(storage, namespace).load();
      expect(loaded).toEqual({
        ok: true,
        value: {
          primary: { status: "value", value: fixture.primary },
          backup: { status: "value", value: fixture.backup },
        },
      });
      expect(storage.getItem(`${namespace}.pending`)).toBeNull();
    }
  });

  it("surfaces corrupt primary, keeps a valid backup and can quarantine owned data", async () => {
    const storage = new MemoryStorage();
    storage.setItem("test.progress.primary", "{not-json");
    storage.setItem("test.progress.backup", JSON.stringify({ schemaVersion: 3, valid: true }));
    const store = createBrowserProgressStore(storage, "test.progress");
    await expect(store.load()).resolves.toEqual({
      ok: true,
      value: {
        primary: { status: "corrupt", raw: "{not-json" },
        backup: { status: "value", value: { schemaVersion: 3, valid: true } },
      },
    });
    await expect(store.quarantinePrimary()).resolves.toEqual({ ok: true, value: undefined });
    expect(storage.getItem("test.progress.primary")).toBeNull();
    expect(storage.getItem("test.progress.quarantine")).toBe("{not-json");
  });

  it("preserves future documents for the codec instead of overwriting them", async () => {
    const storage = new MemoryStorage();
    const store = createBrowserProgressStore(storage, "test.progress");
    const future = {
      schemaVersion: 99,
      soundEnabled: true,
      hapticsEnabled: true,
      reducedMotion: "system",
    };
    await store.save(future);
    await expect(loadWithMemoryFallback(store, decodeSettings)).resolves.toEqual({
      value: { soundEnabled: true, hapticsEnabled: true, reducedMotion: "system" },
      source: "memory",
      writePolicy: "preserve_existing",
      issue: { kind: "future_version" },
    });
    expect(storage.getItem("test.progress.primary")).toBe(JSON.stringify(future));
    expect(storage.getItem("test.progress.quarantine")).toBeNull();
  });

  it("recovers through the core codec and keeps unavailable storage in memory", async () => {
    const storage = new MemoryStorage();
    storage.setItem("test.settings.primary", "{broken");
    storage.setItem(
      "test.settings.backup",
      JSON.stringify({
        schemaVersion: 3,
        soundEnabled: false,
        hapticsEnabled: true,
        reducedMotion: "on",
      }),
    );
    await expect(
      loadWithMemoryFallback(createBrowserProgressStore(storage, "test.settings"), decodeSettings),
    ).resolves.toEqual({
      value: { soundEnabled: false, hapticsEnabled: true, reducedMotion: "on" },
      source: "backup",
      writePolicy: "allow",
      issue: { kind: "recovered_from_backup" },
    });
    expect(storage.getItem("test.settings.quarantine")).toBe("{broken");

    const unavailable = new MemoryStorage();
    unavailable.failGet = namedError("SecurityError");
    await expect(
      loadWithMemoryFallback(createBrowserProgressStore(unavailable), decodeSettings),
    ).resolves.toEqual(
      expect.objectContaining({
        value: { soundEnabled: true, hapticsEnabled: true, reducedMotion: "system" },
        source: "memory",
        writePolicy: "allow",
        issue: expect.objectContaining({ kind: "unavailable", operation: "load" }),
      }),
    );
  });

  it("reports a best-effort quarantine failure without losing recovered gameplay state", async () => {
    const storage = new MemoryStorage();
    storage.setItem("test.settings.primary", "{broken");
    storage.setItem(
      "test.settings.backup",
      JSON.stringify({
        schemaVersion: 3,
        soundEnabled: false,
        hapticsEnabled: false,
        reducedMotion: "off",
      }),
    );
    storage.failSet = namedError("QuotaExceededError");
    await expect(
      loadWithMemoryFallback(createBrowserProgressStore(storage, "test.settings"), decodeSettings),
    ).resolves.toEqual({
      value: { soundEnabled: false, hapticsEnabled: false, reducedMotion: "off" },
      source: "backup",
      writePolicy: "allow",
      issue: { kind: "recovered_from_backup" },
      maintenanceFailure: expect.objectContaining({
        ok: false,
        kind: "quota",
        operation: "save",
      }),
    });
  });

  it("returns typed unavailable, quota and serialization failures", async () => {
    const unavailable = new MemoryStorage();
    unavailable.failGet = namedError("SecurityError");
    await expect(createBrowserProgressStore(unavailable).load()).resolves.toEqual(
      expect.objectContaining({ ok: false, kind: "unavailable", operation: "load" }),
    );

    const full = new MemoryStorage();
    full.failSet = namedError("QuotaExceededError");
    await expect(createBrowserProgressStore(full).save({ value: true })).resolves.toEqual(
      expect.objectContaining({ ok: false, kind: "quota", operation: "save" }),
    );

    await expect(
      createBrowserProgressStore(new MemoryStorage()).save({ value: 1n }),
    ).resolves.toEqual(
      expect.objectContaining({ ok: false, kind: "serialization", operation: "save" }),
    );
  });
});

describe("browser lifecycle composition", () => {
  it("publishes background/foreground transitions and unsubscribes cleanly", () => {
    const document = new LifecycleDocument();
    const window = new LifecycleWindow();
    const port = createBrowserLifecyclePort(
      document as unknown as Document,
      window as unknown as Window,
    );
    const states: LifecycleState[] = [];
    const unsubscribe = port.subscribe((state) => states.push(state));
    expect(port.current()).toBe("active");
    document.visibilityState = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pagehide"));
    document.visibilityState = "visible";
    window.dispatchEvent(new Event("pageshow"));
    unsubscribe();
    document.visibilityState = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(states).toEqual(["background", "active"]);
  });

  it("cancels transient input before serializing stable state", async () => {
    const listeners = new Set<(state: LifecycleState) => void>();
    const order: string[] = [];
    const binding = bindStableStatePersistence({
      lifecycle: {
        current: () => "active",
        subscribe(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      cancelTransient: () => order.push("cancel"),
      saveStable: async () => {
        order.push("save");
        return { ok: true, value: undefined };
      },
    });
    for (const listener of listeners) listener("active");
    for (const listener of listeners) listener("background");
    await expect(binding.flush()).resolves.toEqual({ ok: true, value: undefined });
    expect(order).toEqual(["cancel", "save"]);
    binding.dispose();
    expect(listeners.size).toBe(0);
  });

  it("contains cancellation failures and never persists an unstable drag", async () => {
    let listener: ((state: LifecycleState) => void) | undefined;
    const saveStable = vi.fn(async () => ({ ok: true, value: undefined }) as const);
    const binding = bindStableStatePersistence({
      lifecycle: {
        current: () => "active",
        subscribe(next) {
          listener = next;
          return () => undefined;
        },
      },
      cancelTransient: () => {
        throw new Error("cancel failed");
      },
      saveStable,
    });
    expect(() => listener?.("background")).not.toThrow();
    await expect(binding.flush()).resolves.toEqual(
      expect.objectContaining({ ok: false, kind: "unknown", operation: "save" }),
    );
    expect(saveStable).not.toHaveBeenCalled();
  });

  it("boots no-op media and telemetry without network access", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    await expect(noOpAudioPort.play("move")).resolves.toEqual({ ok: true, value: undefined });
    noOpAudioPort.stopAll();
    await expect(noOpHapticsPort.pulse("move")).resolves.toEqual({ ok: true, value: undefined });
    noOpTelemetryPort.record("boot", { offline: true });
    await expect(noOpTelemetryPort.flush()).resolves.toEqual({ ok: true, value: undefined });
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });
});

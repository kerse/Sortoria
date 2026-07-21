import type { LifecyclePort, PlatformFailure, PlatformResult } from "./ports/index.js";

export type StableStateBinding = Readonly<{
  flush(): Promise<PlatformResult<void>>;
  dispose(): void;
}>;

function unknownFailure(cause: unknown): PlatformFailure {
  return { ok: false, kind: "unknown", operation: "save", cause };
}

export function bindStableStatePersistence(
  options: Readonly<{
    lifecycle: LifecyclePort;
    cancelTransient(): void;
    saveStable(): Promise<PlatformResult<void>>;
  }>,
): StableStateBinding {
  let disposed = false;
  let pending: Promise<PlatformResult<void>> = Promise.resolve({ ok: true, value: undefined });
  const unsubscribe = options.lifecycle.subscribe((state) => {
    if (disposed || state !== "background") return;
    try {
      options.cancelTransient();
    } catch (cause) {
      pending = pending.then(
        () => unknownFailure(cause),
        () => unknownFailure(cause),
      );
      return;
    }
    pending = pending.then(options.saveStable, options.saveStable).catch(unknownFailure);
  });
  return {
    flush: () => pending,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
    },
  };
}

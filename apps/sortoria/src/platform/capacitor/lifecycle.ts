import { App, type AppPlugin } from "@capacitor/app";
import type { BackPort, LifecyclePort, LifecycleState } from "../ports/index.js";

type ListenerHandle = Readonly<{ remove(): Promise<void> }>;

export function createCapacitorLifecyclePort(
  document: Document,
  app: Pick<AppPlugin, "addListener" | "getState"> = App,
): LifecyclePort {
  let state: LifecycleState = document.visibilityState === "hidden" ? "background" : "active";
  const listeners = new Set<(next: LifecycleState) => void>();
  const publish = (next: LifecycleState): void => {
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener(state);
  };
  void app
    .getState()
    .then(({ isActive }) => publish(isActive ? "active" : "background"))
    .catch(() => undefined);
  return {
    current: () => state,
    subscribe(listener) {
      listeners.add(listener);
      let handle: ListenerHandle | undefined;
      const registration = app.addListener("appStateChange", ({ isActive }) =>
        publish(isActive ? "active" : "background"),
      );
      void registration
        .then((registered) => {
          handle = registered;
        })
        .catch(() => undefined);
      return () => {
        listeners.delete(listener);
        void registration.then(() => handle?.remove()).catch(() => undefined);
      };
    },
  };
}

export function createCapacitorBackPort(app: Pick<AppPlugin, "addListener"> = App): BackPort {
  return {
    subscribe(listener) {
      let disposed = false;
      let handle: ListenerHandle | undefined;
      const registration = app.addListener("backButton", () => {
        if (!disposed) listener();
      });
      void registration
        .then((registered) => {
          handle = registered;
        })
        .catch(() => undefined);
      return () => {
        disposed = true;
        void registration.then(() => handle?.remove()).catch(() => undefined);
      };
    },
  };
}

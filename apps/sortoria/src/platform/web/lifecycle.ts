import type { LifecyclePort, LifecycleState } from "../ports/index.js";

export function createBrowserLifecyclePort(document: Document, window: Window): LifecyclePort {
  const current = (): LifecycleState =>
    document.visibilityState === "hidden" ? "background" : "active";
  return {
    current,
    subscribe(listener) {
      let previous = current();
      const publish = (state: LifecycleState): void => {
        if (state === previous) return;
        previous = state;
        listener(state);
      };
      const onVisibility = (): void => publish(current());
      const onPageHide = (): void => publish("background");
      const onPageShow = (): void => publish(current());
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("pagehide", onPageHide);
      window.addEventListener("pageshow", onPageShow);
      return () => {
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("pageshow", onPageShow);
      };
    },
  };
}

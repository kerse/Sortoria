import type { NavigationController, NavigationEffect } from "./machine.js";

export type BrowserBackBinding = Readonly<{
  dispose(): void;
}>;

export function bindBrowserBack(
  options: Readonly<{
    window: Window;
    navigation: NavigationController;
    onEffect(effect: NavigationEffect): void;
    onBack?(): void;
  }>,
): BrowserBackBinding {
  const baseState = { sortoriaNavigation: "base" };
  const guardState = { sortoriaNavigation: "guard" };
  options.window.history.replaceState(baseState, "");
  options.window.history.pushState(guardState, "");
  const onPopState = (): void => {
    options.onBack?.();
    const effect = options.navigation.back();
    options.onEffect(effect);
    if (effect.type !== "exit_requested") options.window.history.pushState(guardState, "");
  };
  options.window.addEventListener("popstate", onPopState);
  return {
    dispose() {
      options.window.removeEventListener("popstate", onPopState);
    },
  };
}

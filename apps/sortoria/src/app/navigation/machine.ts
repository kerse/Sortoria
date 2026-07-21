export type NavigationPage =
  | Readonly<{ kind: "levels" }>
  | Readonly<{ kind: "game"; levelId: string }>;

export type NavigationModal = "settings" | "restart_confirmation" | "reset_confirmation";

export type EntryContext = Readonly<{
  firstRun: boolean;
  resumeLevelId?: string;
}>;

export interface EntryPolicy {
  initialPage(context: EntryContext): NavigationPage;
  showContextOnboarding(context: EntryContext, page: NavigationPage): boolean;
}

export type NavigationState = Readonly<{
  page: NavigationPage;
  modal: NavigationModal | null;
  contextOnboardingVisible: boolean;
}>;

export type NavigationEffect =
  | Readonly<{ type: "none" }>
  | Readonly<{ type: "exit_requested" }>
  | Readonly<{ type: "restart_confirmed" }>
  | Readonly<{ type: "reset_owned_data_confirmed" }>;

export interface NavigationController {
  state(): NavigationState;
  openLevel(levelId: string): void;
  openLevels(): void;
  openSettings(): void;
  requestRestart(hasUnsavedLayout: boolean): NavigationEffect;
  requestReset(): void;
  confirmModal(): NavigationEffect;
  dismissModal(): void;
  dismissOnboarding(): void;
  back(): NavigationEffect;
  subscribe(listener: (state: NavigationState) => void): () => void;
}

function validLevelId(levelId: string): boolean {
  return /^[a-z][a-z0-9_]*$/u.test(levelId);
}

export function createNavigationController(
  options: Readonly<{
    entry: EntryContext;
    policy: EntryPolicy;
  }>,
): NavigationController {
  const initialPage = options.policy.initialPage(options.entry);
  let state: NavigationState = {
    page: initialPage,
    modal: null,
    contextOnboardingVisible: options.policy.showContextOnboarding(options.entry, initialPage),
  };
  const listeners = new Set<(state: NavigationState) => void>();
  const publish = (): void => {
    for (const listener of listeners) listener(state);
  };
  const update = (next: NavigationState): void => {
    if (next === state) return;
    state = next;
    publish();
  };
  return {
    state: () => state,
    openLevel(levelId) {
      if (!validLevelId(levelId)) throw new RangeError("Invalid navigation level ID");
      update({ page: { kind: "game", levelId }, modal: null, contextOnboardingVisible: false });
    },
    openLevels() {
      if (state.page.kind === "levels" && state.modal === null && !state.contextOnboardingVisible)
        return;
      update({ page: { kind: "levels" }, modal: null, contextOnboardingVisible: false });
    },
    openSettings() {
      if (state.modal === "settings") return;
      update({ ...state, modal: "settings" });
    },
    requestRestart(hasUnsavedLayout) {
      if (!hasUnsavedLayout) return { type: "restart_confirmed" };
      update({ ...state, modal: "restart_confirmation" });
      return { type: "none" };
    },
    requestReset() {
      update({ ...state, modal: "reset_confirmation" });
    },
    confirmModal() {
      if (state.modal === "restart_confirmation") {
        update({ ...state, modal: null });
        return { type: "restart_confirmed" };
      }
      if (state.modal === "reset_confirmation") {
        update({ page: { kind: "levels" }, modal: null, contextOnboardingVisible: false });
        return { type: "reset_owned_data_confirmed" };
      }
      return { type: "none" };
    },
    dismissModal() {
      if (state.modal) update({ ...state, modal: null });
    },
    dismissOnboarding() {
      if (state.contextOnboardingVisible) update({ ...state, contextOnboardingVisible: false });
    },
    back() {
      if (state.modal) {
        update({ ...state, modal: null });
        return { type: "none" };
      }
      if (state.contextOnboardingVisible) {
        update({ ...state, contextOnboardingVisible: false });
        return { type: "none" };
      }
      if (state.page.kind === "game") {
        update({ page: { kind: "levels" }, modal: null, contextOnboardingVisible: false });
        return { type: "none" };
      }
      return { type: "exit_requested" };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

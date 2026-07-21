import type {
  NavigationController,
  NavigationEffect,
  NavigationModal,
  NavigationPage,
} from "./machine.js";
import type { FeedbackPort } from "../../features/feedback/index.js";
import "./navigation.css";

export type NavigationView = Readonly<{ dispose(): void }>;

export type NavigationViewCopy = Readonly<{
  onboarding: string;
  dismissOnboarding: string;
  settingsHeading: string;
  restartHeading: string;
  restartMessage: string;
  resetHeading: string;
  resetMessage: string;
  confirm: string;
  cancel: string;
  close: string;
}>;

function clear(element: Element): void {
  while (element.firstChild) element.firstChild.remove();
}

function pageKey(page: NavigationPage): string {
  return page.kind === "levels" ? "levels" : `game:${page.levelId}`;
}

export function createNavigationView(
  options: Readonly<{
    document: Document;
    mount: HTMLElement;
    navigation: NavigationController;
    copy: NavigationViewCopy;
    renderPage(host: HTMLElement, page: NavigationPage): void;
    renderSettings?(host: HTMLElement): void;
    onEffect(effect: NavigationEffect): void;
    feedback?: FeedbackPort;
  }>,
): NavigationView {
  const { document, mount, navigation, copy } = options;
  clear(mount);
  const pageHost = document.createElement("div");
  pageHost.className = "navigation__page";
  pageHost.dataset.testid = "navigation-page";
  const overlayHost = document.createElement("div");
  overlayHost.className = "navigation__overlay";
  mount.append(pageHost, overlayHost);
  let renderedPage = "";
  let renderedModal: NavigationModal | null = null;
  let renderedOnboarding = false;
  let focusOrigin: HTMLElement | null = null;
  let modalKeydown: ((event: KeyboardEvent) => void) | undefined;
  let modalFocusIn: ((event: FocusEvent) => void) | undefined;

  const removeOverlay = (): void => {
    if (modalKeydown) document.removeEventListener("keydown", modalKeydown);
    if (modalFocusIn) document.removeEventListener("focusin", modalFocusIn);
    modalKeydown = undefined;
    modalFocusIn = undefined;
    pageHost.inert = false;
    clear(overlayHost);
  };

  const render = (): void => {
    const state = navigation.state();
    const nextPage = pageKey(state.page);
    if (nextPage !== renderedPage) {
      renderedPage = nextPage;
      clear(pageHost);
      options.renderPage(pageHost, state.page);
    }

    if (state.modal === renderedModal && state.contextOnboardingVisible === renderedOnboarding)
      return;
    const closingModal = renderedModal !== null && state.modal === null;
    if (renderedModal === null && state.modal !== null)
      focusOrigin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    renderedModal = state.modal;
    renderedOnboarding = state.contextOnboardingVisible;
    removeOverlay();

    if (state.modal) {
      pageHost.inert = true;
      const dialog = document.createElement("section");
      dialog.className = "navigation__modal";
      dialog.dataset.testid = "navigation-modal";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      const heading = document.createElement("h2");
      heading.id = "navigation-modal-heading";
      heading.tabIndex = -1;
      dialog.setAttribute("aria-labelledby", heading.id);
      const body = document.createElement("div");
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.textContent = state.modal === "settings" ? copy.close : copy.cancel;
      cancel.addEventListener("click", () => {
        options.feedback?.notify({ type: "ui_back" });
        navigation.dismissModal();
      });
      if (state.modal === "settings") {
        heading.textContent = copy.settingsHeading;
        options.renderSettings?.(body);
        dialog.append(heading, body, cancel);
      } else {
        const message = document.createElement("p");
        const confirm = document.createElement("button");
        confirm.type = "button";
        confirm.dataset.testid = "confirm-modal";
        confirm.textContent = copy.confirm;
        heading.textContent =
          state.modal === "restart_confirmation" ? copy.restartHeading : copy.resetHeading;
        message.textContent =
          state.modal === "restart_confirmation" ? copy.restartMessage : copy.resetMessage;
        confirm.addEventListener("click", () => {
          options.feedback?.notify({ type: "ui_confirmed" });
          options.onEffect(navigation.confirmModal());
        });
        dialog.append(heading, message, confirm, cancel);
      }
      overlayHost.append(dialog);
      modalKeydown = (event): void => {
        if (event.key === "Escape") {
          event.preventDefault();
          navigation.dismissModal();
          return;
        }
        if (event.key !== "Tab") return;
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button, input, select"));
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first || document.activeElement === heading)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      };
      document.addEventListener("keydown", modalKeydown);
      modalFocusIn = (event): void => {
        if (!dialog.contains(event.target as Node)) heading.focus();
      };
      document.addEventListener("focusin", modalFocusIn);
      heading.focus();
      return;
    }

    if (state.contextOnboardingVisible) {
      const hint = document.createElement("aside");
      hint.className = "navigation__onboarding";
      hint.dataset.testid = "context-onboarding";
      const text = document.createElement("p");
      text.textContent = copy.onboarding;
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.textContent = copy.dismissOnboarding;
      dismiss.addEventListener("click", () => {
        options.feedback?.notify({ type: "ui_confirmed" });
        navigation.dismissOnboarding();
      });
      hint.append(text, dismiss);
      overlayHost.append(hint);
      return;
    }

    if (closingModal && focusOrigin?.isConnected) focusOrigin.focus();
    focusOrigin = null;
  };

  const unsubscribe = navigation.subscribe(render);
  render();
  return {
    dispose() {
      unsubscribe();
      removeOverlay();
      clear(mount);
    },
  };
}

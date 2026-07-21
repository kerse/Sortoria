import type { BackPort } from "../platform/ports/index.js";

export function bindNativeRootBack(
  back: BackPort,
  view: Readonly<{ back(): boolean }>,
  exit: () => void | Promise<void>,
  onBack?: () => void,
): () => void {
  return back.subscribe(() => {
    onBack?.();
    if (!view.back()) void exit();
  });
}

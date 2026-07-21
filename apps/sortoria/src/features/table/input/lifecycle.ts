import type { LifecyclePort } from "../../../platform/ports/index.js";
import type { DragController } from "./types.js";

export function bindDragToLifecycle(
  drag: Pick<DragController, "cancel">,
  lifecycle: LifecyclePort,
): () => void {
  if (lifecycle.current() === "background") drag.cancel();
  return lifecycle.subscribe((state) => {
    if (state === "background") drag.cancel();
  });
}

import { StatusBar, Style, type StatusBarPlugin } from "@capacitor/status-bar";
import type { PlatformResult } from "../ports/index.js";

export async function initializeCapacitorSystemBars(
  statusBar: Pick<StatusBarPlugin, "setOverlaysWebView" | "setStyle"> = StatusBar,
): Promise<PlatformResult<void>> {
  try {
    await statusBar.setOverlaysWebView({ overlay: true });
    await statusBar.setStyle({ style: Style.Dark });
    return { ok: true, value: undefined };
  } catch (cause) {
    return { ok: false, kind: "unknown", operation: "system_bars", cause };
  }
}

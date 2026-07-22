import { Haptics, type HapticsPlugin, ImpactStyle, NotificationType } from "@capacitor/haptics";
import type { HapticsPort, PlatformResult } from "../ports/index.js";

export function createCapacitorHapticsPort(
  haptics: Pick<HapticsPlugin, "impact" | "notification" | "selectionChanged"> = Haptics,
): HapticsPort {
  return {
    async pulse(cue): Promise<PlatformResult<void>> {
      try {
        if (
          cue === "card_lift_selection" ||
          cue === "drop_target_selection" ||
          cue === "card_drop_selection" ||
          cue === "card_return"
        )
          await haptics.selectionChanged();
        else if (cue === "level_success")
          await haptics.notification({ type: NotificationType.Success });
        else if (cue === "check_incorrect")
          await haptics.notification({ type: NotificationType.Warning });
        else
          await haptics.impact({
            style: cue === "card_drop_medium" ? ImpactStyle.Medium : ImpactStyle.Light,
          });
        return { ok: true, value: undefined };
      } catch (cause) {
        return { ok: false, kind: "unknown", operation: "haptics", cause };
      }
    },
  };
}

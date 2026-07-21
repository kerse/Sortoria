# Android TalkBack acceptance script

This script is executed against the exact AND-02 artifact on each required Android device. Browser automation does not satisfy this evidence gate.

## Setup

- Record artifact checksum, app version, device/OS, font scale, display size, locale and tester.
- Enable TalkBack and system reduced motion; disconnect the device from the network after installation.
- Start from a clean app-owned storage state. Do not clear unrelated application or browser data.

## Card → Move → destination flow

1. Navigate to the first card by swipe. Verify TalkBack announces card name, current container, error state when present and the available move action.
2. Activate the card. Verify the move dialog has an announced heading and exposes the tray plus every category as named targets.
3. Cancel with Android Back. Verify focus returns to the same card and no placement changes.
4. Open Move again, choose a category and verify the moved-card announcement, new container and restored card focus.
5. Complete every card using only TalkBack actions. No precise drag, color, sound or haptic cue may be required.

## Check, correction and completion

1. Verify Check is unavailable until the tray is empty and readiness is announced when it becomes available.
2. Create one error and activate Check. Verify the error count is announced and focus moves to the first incorrect card without revealing explanations.
3. Correct the card through Move, check again and verify completion, result, approved explanation policy and Replay/Next/Levels actions.
4. Activate Replay. Verify focus enters the visible table and the stored best result is not worsened.

## Lifecycle and layout

1. During an open Move dialog, background and restore the app; verify transient UI closes safely and stable state remains.
2. Repeat at maximum supported font scale and display size. Every action must remain reachable and at least 44×44 CSS px equivalent.
3. Exercise system Back in order: modal → level → root. Confirm the app exits only from root.

## Evidence

Attach screen recording, TalkBack transcript/notes and defects to AND-02 evidence. Record each step as pass/fail/blocker; do not mark A11Y physical acceptance complete from this document alone.

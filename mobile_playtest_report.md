# Sortwise mobile acceptance report

Date: 2026-07-17

## Automated preliminary pass

The Playwright suite is the repeatable preliminary pass. It covers portrait widths 360, 375, 390, and 430 px; short and tall dynamic viewport heights; all eight levels in sequence; unlock/replay/reload; pointer and CDP touch drag, misses, touch cancellation, tab backgrounding, edge auto-scroll, and orientation cancellation; storage corruption/unavailability/reset; keyboard focus; text status; reduced motion; sticky-control bounds; and horizontal overflow. CSS safe-area declarations are checked statically, but non-zero device insets remain part of the physical-device pass.

Run it with:

```powershell
npm test
```

This pass uses desktop Chromium/Edge emulation. It is not evidence of a pass in mobile Safari or Android Chrome.

## Physical-device matrix

Serve the repository to the local network:

```powershell
python -m http.server 4173 --bind 0.0.0.0
```

Open `http://<computer-lan-ip>:4173` on each phone. Record the actual model and browser version; do not substitute desktop responsive mode.

| Device | OS/browser | 360–430 px portrait | Dynamic address bar | Safe area/bottom bar | All 8 levels by touch | Result |
| --- | --- | --- | --- | --- | --- | --- |
| iPhone | Safari (current) | Pending physical run | Pending | Pending | Pending | Pending |
| Android phone | Chrome (current) | Pending physical run | Pending | Pending | Pending | Pending |

For each phone, cover slow and fast drags in every direction, a miss outside a zone, a system-cancel/background event, orientation change, scrolling at least one 12–16-card level (levels 2–7), Check/Recheck, Next level, replay, reload, browser close/reopen, reset, and a corrupted saved value.

Stop the run and file a blocker if a card jumps away from the finger, the page scrolls instead of the active card, a clone remains after cancellation, content is hidden by browser chrome/safe area, or progress/unlocking is inconsistent.

## Moderated playtest sheet (3–5 people)

Give only this prompt: “Sort every card into the area where you think it belongs.” Do not teach the controls unless the participant is blocked. One row is one participant.

| Participant | Device | First successful card | Level reached | Per-level times (L1–L8) | Total time | Wrong checks | Drag misses | Asked for help? | Wants to continue? | Confusing card/label | Notes |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| P1 | Pending |  |  |  |  |  |  |  |  |  |  |
| P2 | Pending |  |  |  |  |  |  |  |  |  |  |
| P3 | Pending |  |  |  |  |  |  |  |  |  |  |
| P4 (optional) | Pending |  |  |  |  |  |  |  |  |  |  |
| P5 (optional) | Pending |  |  |  |  |  |  |  |  |  |  |

Acceptance target: every participant understands the task without coaching; no participant is blocked by drag/scroll behavior; all complete the set or stop only for time; repeated confusion is attached to a specific card, category label, or interaction. Fix blockers and repeat the affected device/session before adding levels or effects.

# 0004: Accessible card move interaction

- Status: Accepted for the web vertical slice
- Date: 2026-07-20
- Scope: A11Y-01

## Decision

The accessible alternative to pointer dragging is an explicit card → Move → destination flow.
Each card is a native button whose accessible name includes the card, its current container,
its validation state when incorrect, and the Move action while movement is available. Activating
the card opens a labelled, non-modal destination chooser. Choosing a destination moves the card,
announces the result, closes the chooser, and returns focus to the same card. Escape and Cancel
close the chooser without moving the card and also restore focus.

This is the accepted engineering and UX baseline for the web vertical slice. The availability
rule remains an injected policy so product UX can replace or narrow the pattern without changing
the renderer or domain core. Movement is disabled after completion, including removal of the
Move action and dialog semantics from card accessible names.

## Consequences

- A level can be completed with keyboard or touch assistive technology without precise dragging.
- ARIA drag-and-drop is not required and is not the sole accessible interaction.
- Copy is localized through the same fixture boundary and is exercised with the pseudolocale.
- Exact-artifact TalkBack acceptance remains part of AND-02; the manual script is in
  `docs/quality/android-talkback-checklist.md`.

# Game core

Home for pure TypeScript game logic. `CORE-01` provides deterministic session creation, restart and card movement in logical `0..10_000` container-local coordinates. This package may import only `@sortoria/game-contracts`; it must not import DOM, Node runtime APIs, content, Capacitor, Tauri, browser storage or rendering code.

Expected responsibilities:

- create and serialize game state;
- calculate free card placements and stacking order;
- move cards and validate drop targets;
- check answers and derive feedback state;
- expose deterministic test helpers.

The web prototype's `js/game.js` is reference material only.

`CORE-03` persists only versioned progress and settings documents. Unfinished-session persistence remains disabled until product and UX approve a resume policy; no session codec or storage adapter is exposed before that decision.

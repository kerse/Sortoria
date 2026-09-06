# E2E-01 production regression audit

Date: 2026-07-21

The production Playwright suite migrates prototype risks, not prototype markup, timing, exact
styles, or the eight-level content signature. It runs against the built Vite output and uses roles,
stable test IDs, and visible behavior. The `rendererFixture` public driver is limited to fault
injection, deterministic event evidence, and geometry setup that cannot be reached reliably through
the black-box UI.

## Prototype disposition

| Prototype suite | Production evidence | Disposition |
| --- | --- | --- |
| `free-placement.spec.js` | core placement properties; renderer identity/bounds; lower-edge drop; clone tracking | Adapted by invariant |
| `stage1.spec.js` | navigation entry policy and levels/game transitions | Rewritten for approved production UX |
| `stage3.spec.js` | navigation onboarding, modal Back order, restart/reset | Rewritten for production state machine |
| `stage4.spec.js` | renderer state/focus; check enablement; responsive 360/390/430 layouts | Adapted by invariant |
| `stage5.spec.js` | threshold, capture, committed/missed drop, cancel, lost capture, disposal | Adapted by interaction risk |
| `stage6.spec.js` | incomplete/error/correction/completion/replay/best-result flow | Adapted by gameplay contract |
| `stage7.spec.js` | versioned codec unit tests plus browser reload, corrupt quarantine, reset, interrupted write, future preservation | Adapted and expanded |
| `stage8.spec.js` | production tokens, focus, error text/icon, reduced motion, axe | Exact colors and durations intentionally discarded |
| `stage9.spec.js` | touch stack recovery, auto-scroll, orientation/background cancel, keyboard flow, max font | Adapted by mobile/a11y risk |
| `levels.spec.js` | content schema/reference/checksum and invalid fixtures | Exact eight-level signature remains archive-only |
| `card-visuals.spec.js` | one production level contract and safe renderer visual metadata | Prototype atlas remains archive-only |

No prototype test is silently skipped. Archive-only assertions are deliberately excluded because
launch content volume, final assets, and ten locales belong to CNT-03. Physical Android assertions
belong to AND-02 and cannot be satisfied by Playwright emulation.

## Production gate coverage

| Risk | Evidence |
| --- | --- |
| move/drop/miss/tap/cancel/capture | pointer black-box and deterministic fault-injection scenarios |
| resize/scroll/overlap/orientation/background | responsive renderer and pointer lifecycle scenarios |
| check/correction/result/replay | complete gameplay scenario and keyboard accessible completion |
| persistence | settings reload/first-cue; progress reload/corrupt/reset/pending/future-version scenarios |
| accessibility/localization | keyboard flow, axe, 200% font, reduced motion, pseudolocale |
| supported web sizes | 360, 390, and 430 CSS px plus 360×800 high-font gameplay |

Explicit timing windows document either fault injection or gesture timing. Examples are waiting
past a delayed handler to detect late commits, holding still longer than the velocity sample window,
and reproducing a long drag. The verifier requires a reason beside every `waitForTimeout`.
Normal synchronization uses locator assertions or `expect.poll`; interruption tests use the
Playwright clock to visit flight, slide, hold, correction and pending-commit states deterministically.

The test server builds fresh web output before previewing it. A previous native QA build must never
stand in for the production browser fixtures. `tactility.spec.ts` also exercises trusted mouse and
Chromium touch input so synthetic pointer events cannot conceal capture regressions.

The archived prototype suite remains present and independently runnable from
`prototypes/web-v1`; it is not imported by production modules or included in the production CI gate.

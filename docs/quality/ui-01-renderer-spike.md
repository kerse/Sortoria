# UI-01 renderer performance/geometry spike

## Scope and artifact

This report records the reproducible browser baseline for `UI-01`. The isolated
production-harness entry is `apps/sortoria/spike.html`; it is built by the same
Vite configuration and uses the same design-token package as the application,
but it is not imported by the production application entry.

The fixture renders 18 real HTML button elements with long pseudo-localized
labels, overlap, rotations, deterministic logical coordinates and explicit
z-order. At `fontScale=2`, a 180-frame synthetic Pointer Events trace uses the
same throttled visual-update and edge-zone logic as manual input. It records
pointer-handler-to-visual-frame latency, frame gaps, long-task entries, scroll
distance, top-card retrieval and multiple Chromium heap samples when that
non-standard counter is available.

## Reproduction

1. Build and serve the app with the repository-pinned Node 24.18.0 and pnpm
   11.15.1.
2. Open `spike.html?autorun=1&fontScale=2` from the built app.
3. Run at 360 × 800 and 430 × 900 CSS pixels.
4. Read the JSON result from `[data-testid="spike-results"]` and inspect browser
   warnings/errors.

For a physical-input trace, open `spike.html?fontScale=2&mode=manual`, choose
**Arm physical-input trace**, drag the highest card to the lower edge and
release it. This mode records real pointer-event receipt to the first visual
frame using the same instrumentation. End-to-end touch latency still requires
platform tracing because browser event receipt excludes digitizer/OS delivery.

The automated scripted and manual lifecycles are scenarios in
`apps/sortoria/e2e/foundation.spec.ts`. Unit coverage also verifies the exact
18-card layout, unique IDs, bounded logical coordinates and supported fixture
card counts. The browser scenario checks 360 → 390 → 430 → 360 resize, logical
layout preservation, horizontal overflow, card reachability, top-card hit-test
and metric/capability invariants. `pnpm ci:check` builds both HTML entries and
verifies that every static reference remains valid under a non-root deployment
base.

## Chromium baseline — 2026-07-20

These measurements came from the Codex in-app Chromium browser on this host:

- Windows 11 Home 10.0.26200, build 26200;
- AMD Ryzen 7 2700, 16 logical processors;
- 25,703,063,552 bytes visible RAM (approximately 23.9 GiB);
- repository runtime Node.js 24.18.0 and pnpm 11.15.1;
- runner identifier `Codex in-app Browser / 2026-07-20`; the browser control
  surface does not expose its Chromium build number, so a future comparison
  must record this limitation and use the same runner identifier or establish a
  newly versioned baseline.

They are a software baseline, not physical-device evidence.
The scripted values start when a synthetic `pointermove` reaches the handler;
they must not be reported as digitizer-to-display physical touch latency.

| Viewport / font | Frames / duration | First / p95 input → frame | p95 / max frame gap | Long tasks | Heap delta | Scroll | Top card |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 360 × 800 / 200% | 180 / 3242.0 ms | 118.9 / 20.9 ms | 21.4 / 75.7 ms | 0 (supported) | −348,920 B | 292.7 px | `spike_card_17` |
| 430 × 900 / 200% | 180 / 3173.5 ms | 142.3 / 16.4 ms | 17.1 / 47.8 ms | 0 (supported) | −193,076 B | 132.7 px | `spike_card_17` |

At both widths, all 18 cards were horizontally reachable and neither the page
nor the surface had positive horizontal overflow. The 360 px surface was 560 px
high; the 430 px surface was 630 px high; both had a 1,152 px scroll height.
Both runs retrieved the intended highest-z card at its translated end position
before transform cleanup. Browser warning/error logs were empty.

Heap deltas and eight samples per run use Chromium's optional
`performance.memory` extension and include runtime allocation/GC noise. They
are useful for detecting a trend across repeated runs in the same environment,
not as a cross-device memory claim. `longTaskSupported` makes an unsupported
observer distinguishable from a true zero count. The observed first-frame and
frame-gap spikes are deliberately retained as the baseline rather than
interpreted against an invented threshold.

The published heap sample sequences (bytes) are:

- 360 × 800: `6,232,720; 6,809,584; 6,853,516; 6,898,088; 6,940,652;
  5,841,340; 5,883,800; 5,883,800` — min 5,841,340, peak 6,940,652,
  range 1,099,312;
- 430 × 900: `8,542,938; 8,130,730; 8,174,370; 8,218,826; 8,261,094;
  8,307,414; 8,349,862; 8,349,862` — min 8,130,730, peak 8,542,938,
  range 412,208.

## Gate status and deferred Android evidence

The browser geometry and instrumentation scope of `UI-01` is complete. On
2026-07-20, product owner Кирилл approved separating the production-browser
renderer gate from the future exact-artifact Android gate. This report therefore
permits the DOM production renderer work to begin; it does not claim Android
readiness or weaken `AND-02`.

Before `AND-02` can close, QA/product/tech owners must provide and record:

- the exact lower-bound Android model and minimum supported OS;
- approved blocking thresholds for touch/input latency, frame stability/long
  tasks and memory;
- three repeated manual-input runs plus a platform trace of this production
  workload on that physical device, recording the individual heap samples and
  approved latency/frame/long-task statistics.

If the physical run exceeds an approved threshold, the next action is a
renderer ADR backed by the profile. This browser trace justifies starting the
documented DOM-first implementation, but cannot by itself justify shipping the
Android artifact or moving to Canvas/PixiJS.

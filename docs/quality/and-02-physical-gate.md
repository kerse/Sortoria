# AND-02 physical Android vertical-slice gate

Status: **not passed**. No physical Android device evidence or moderated participants have been supplied. AND-01 was explicitly bypassed for scheduling, but that exception does not satisfy any row below.

## Exact artifact

Build with `pnpm --filter @sortoria/app android:qa`. The resulting `app-qa.apk` uses release-equivalent, non-debuggable code and the ordinary Android debug signing key solely for QA installation. Record one SHA-256 and use that same APK for every device run and playtest session; rebuilding invalidates the shared-artifact claim.

Current candidate: version `0.1.0-qa` / code 1, 3,201,183 bytes, SHA-256 `5E60F2FE95857267B11A88FBAA6597B9373369E3AC71C482408564EAD41854B2`, APK Signature Scheme v2 with one Android Debug signer. It is a candidate until the first physical run; any code or content change requires rebuilding and replacing this record.

## Required matrix

The named physical models must be recorded before execution. Profiles are blocking; blank model cells are not a pass.

| Role | Required profile | Exact model / OS | Evidence | Status |
| --- | --- | --- | --- | --- |
| Lower bound | 2 GB RAM, 64-bit Cortex-A53-class or slower, Android 7–9, 60 Hz | Pending owner/device inventory | Pending | Blocked |
| Mid tier | 4–6 GB RAM, Android 12–14, 60/90 Hz | Pending owner/device inventory | Pending | Blocked |
| Current | Supported contemporary phone, Android 15–16 | Pending owner/device inventory | Pending | Blocked |

Run low/mid/current at default settings; repeat the lower-bound device with maximum supported font/display size, reduced motion and TalkBack. The [TalkBack checklist](android-talkback-checklist.md) remains mandatory.

## Blocking performance policy

These engineering thresholds apply to three repeated runs of cold start, ordinary eight-card completion and the 18-card stress workload on the lower-bound device:

- no crash, ANR, frozen frame (700 ms or longer), stuck drag layer or user-visible interaction blocker;
- cold TTID below 5 seconds on every run, with median below 2.5 seconds;
- input-to-next-frame p95 at or below 100 ms and maximum below 200 ms during scripted/manual drag;
- at least 95% of measured interaction frames at or below the device's frame deadline; regression versus the recorded browser baseline must be within 10%;
- total PSS below 220 MiB and growth from first to third completed run below 20 MiB after returning to the same stable screen;
- zero unexpected network connection and no merged permission beyond the documented `VIBRATE` and application-scoped receiver permission.

[Android's rendering guidance](https://developer.android.com/topic/performance/vitals/render) documents 16 ms as the 60 Hz frame target and 700 ms as a frozen frame; its [startup guidance](https://developer.android.com/topic/performance/vitals/launch-time) treats cold TTID of 5 seconds or more as excessive. `dumpsys gfxinfo` can cover the native View/WebView shell but does not by itself expose every inner web frame, so the Android trace is paired with the QA-only in-page stress entry embedded in the same APK. Memory evidence uses the documented [`dumpsys meminfo`](https://developer.android.com/tools/dumpsys) PSS snapshots.

For refresh rate `R`, the frame deadline is `D = 1000 / R` milliseconds. From the in-page JSON, compute `withinDeadline = count(frameGapsMs <= D) / frameGapsMs.length`; this must be at least 95%. Compare `inputToFrameP95Ms`, `p95FrameGapMs` and `maxFrameGapMs` separately with the UI-01 browser baseline using `(android - browser) / browser`; none may regress by more than 10%, and the absolute 100/200 ms input limits and zero-700 ms-frame rule still take precedence. `gfxinfo` frozen/janky frames, in-page `frameGapsMs`/`inputLatenciesMs`, and Perfetto are reported as separate layers rather than merged into a misleading single percentage.

## Device protocol

From `apps/sortoria`, with one authorized device connected:

```powershell
pnpm android:qa
$sha = "5E60F2FE95857267B11A88FBAA6597B9373369E3AC71C482408564EAD41854B2"
$run = "device1-run1"
pwsh scripts/android-device-smoke.ps1 -Phase Baseline -ExpectedSha256 $sha -RunId $run -CleanInstall
# Manually open the accessible Move dialog, then:
pwsh scripts/android-device-smoke.ps1 -Phase DialogBack -ExpectedSha256 $sha -RunId $run
# Complete the level, then:
pwsh scripts/android-device-smoke.ps1 -Phase PostCompletion -ExpectedSha256 $sha -RunId $run
# Run the QA-only 18-card entry embedded in that exact APK:
pwsh scripts/android-device-smoke.ps1 -Phase Performance -ExpectedSha256 $sha -RunId $run
# Return to the root gameplay screen, then:
pwsh scripts/android-device-smoke.ps1 -Phase RootBack -ExpectedSha256 $sha -RunId $run
```

The script fails if either the local or installed base APK differs from `-ExpectedSha256`. Evidence is isolated under `SHA-256 / serial / run ID / phase`, so devices and repeats cannot overwrite one another. Baseline temporarily disables Wi-Fi/mobile data and restores their original states in `finally`, including failed runs.

For each device also execute slow/fast drag, miss, cancel, scrolling, rotation policy, background/foreground, process kill, corrupt/future storage, low-storage simulation, clean/update install, maximum font/display size and the 18-card trace. Attach screenshots, UI XML, logcat, activity state, `gfxinfo`, `meminfo`, trace and defect IDs. Browser or emulator output is supplementary only.

## Moderated playtest

Prompt only: “Sort every card into the area where you think it belongs.” Do not explain controls unless the participant is blocked.

| Participant | Device | Understood unaided | First-card time | Completion time | Drag misses | Asked for help | Wants next level | Blocker/confusion |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |
| P1 | Pending |  |  |  |  |  |  |  |
| P2 | Pending |  |  |  |  |  |  |  |
| P3 | Pending |  |  |  |  |  |  |  |
| P4 | Pending |  |  |  |  |  |  |  |
| P5 | Pending |  |  |  |  |  |  |  |

Pass requires 5/5 to understand the task without control coaching, nobody blocked by overlap/scroll/drag, median completion at or below 120 seconds, and every repeated confusion attached to a fixable content/UI cause. Human rows must not be synthesized.

## Nine-criterion ledger

| Criterion | Current evidence | Status |
| --- | --- | --- |
| Pure deterministic core | CI/property tests | Pass |
| Approved single-level content | CNT-02 validation/sign-off | Pass |
| Determinism/serialization | core/persistence tests | Pass |
| 360/390/430 responsive reachability | production browser E2E | Pass (browser only) |
| Physical touch/cancel/Back/rotation | None | Blocked |
| Keyboard/screen-reader alternative | browser E2E; physical TalkBack absent | Blocked |
| Offline cold start/storage safety | browser and build evidence; physical run absent | Blocked |
| Lower-bound 18-card performance | browser baseline only | Blocked |
| Five-person moderated playtest | None | Blocked |

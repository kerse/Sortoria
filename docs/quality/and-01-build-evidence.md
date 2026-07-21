# AND-01 Android shell evidence

Date: 2026-07-21 (Europe/Belgrade)

Status: **acceptance not passed**; independent review 8.9/10. Product owner Кирилл explicitly authorized continuing to later tasks on 2026-07-21 without treating this exception as native evidence or Android readiness.

## Verified

- Pinned Node 24.18.0 / pnpm 11.15.1 native-only Vite build and Capacitor 8.4.2 sync completed.
- Sync verifier matched all `dist` files byte-for-byte with the Android public assets and rejected fixture HTML pages.
- Gradle wrapper 8.14.3 completed `assembleDebug` and `bundleRelease` with Android SDK 36 from a clean build directory.
- Debug APK: 4,155,467 bytes, SHA-256 `678AC3136208311C47A3E2128601EE3071F9FD9C7413DDC6F1EEFCF4916D97C3`; APK Signature Scheme v2, one Android Debug signer.
- Release-like unsigned AAB: 3,024,421 bytes, SHA-256 `51E2DAD5582E32EBDA4EE7E234D45942718A1E38D9B9369F91924728920EA5C4`.
- Merged debug manifest version is `0.1.0` / code 1 and contains no `INTERNET` permission. Inventory is `android.permission.VIBRATE` plus AndroidX's application-scoped `com.sortoria.game.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
- Production browser smoke loaded the exact eight-card `edible_or_not` entry, completed it through the accessible move flow, and observed the versioned `sortoria.progress.primary` document. This covers the local web payload and storage composition but is not represented as native-device evidence.
- Capacitor adapter tests cover lifecycle state, native Back cleanup, haptic mapping/failure containment, and status-bar configuration/failure containment.
- The production input composition shares the native lifecycle port with feedback and cancels active/pending drag state on `background`; binding/cleanup has dedicated regression tests.
- Full `pnpm ci:check` passed with 140 unit/integration tests and 22 E2E tests. The previously intermittent target-haptic scenario additionally passed 10/10 repeated runs after target-notification state was made explicit.

## Local emulator constraint

The installed `Medium_Phone_API_35` AVD could not start on this host. Emulator 34.2.16 reported that x86_64 requires hardware acceleration; Windows `systeminfo` reported `Virtualization Enabled In Firmware: No`. Enabling firmware virtualization requires an owner-controlled BIOS/reboot change and was not performed. Therefore offline native install/first-run, background/foreground, and system-Back execution evidence remains open on an emulator or physical device; it must not be inferred from the browser smoke.

This environment constraint is explicit input to the independent AND-01 review. AND-02 still requires physical-device evidence regardless of later emulator success.

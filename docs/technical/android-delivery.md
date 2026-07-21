# Android delivery baseline

## AND-01 policy

- Capacitor `8.4.2`, application ID `com.sortoria.game`, app version `0.1.0` (`versionCode 1`).
- Android min SDK 24, compile/target SDK 36, Java language level 21, Gradle wrapper 8.14.3.
- Phone-first portrait activity. Tablet/Chromebook optimization is not claimed by this slice.
- The identifier is the engineering baseline until the release owner confirms Play Console ownership. Changing it after publishing creates a different application.
- Release signing keys and passwords are never stored in Git. The AND-01 release-like AAB is intentionally unsigned; REL-01 owns release-key custody and final signing.

## Reproducible commands

Use the repository-pinned Node 24.18.0 and pnpm 11.15.1, set `ANDROID_HOME` to an SDK containing Android 36, and set `JAVA_HOME` to JDK 21 or newer.

```powershell
pnpm --filter @sortoria/app android:debug
pnpm --filter @sortoria/app android:qa
pnpm --filter @sortoria/app android:bundle
```

Both commands create a native-only Vite bundle, run `cap sync android`, verify copied-file hashes and policy values, then invoke the checked-in Gradle wrapper. Expected outputs:

- `apps/sortoria/android/app/build/outputs/apk/debug/app-debug.apk` — installable and debug-signed.
- `apps/sortoria/android/app/build/outputs/apk/qa/app-qa.apk` — non-debuggable release-equivalent QA APK signed only with the standard debug key; use this exact artifact for AND-02 device evidence, never for store distribution.
- `apps/sortoria/android/app/build/outputs/bundle/release/app-release.aab` — release-like unsigned bundle for build verification only.

## Platform and privacy inventory

- App lifecycle and system Back: `@capacitor/app`. At the single-page root, Back exits the application.
- Haptics: `@capacitor/haptics`; merged permission `android.permission.VIBRATE` is required for explicit user feedback and is not a runtime prompt.
- Safe area/system bars: CSS `env(safe-area-inset-*)` plus `@capacitor/status-bar`.
- Progress/settings: versioned first-party documents in the WebView local storage; corrupt/future documents use the existing quarantine/read-only policy.
- Network: the slice has no endpoint, remote asset, analytics, advertising, or account SDK. The app manifest explicitly removes Capacitor's default `INTERNET` permission.
- Android may add its application-scoped `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; it is a signature-level internal receiver guard, not a user-data permission.

## Smoke protocol

1. Build the debug APK from a synced native-only bundle.
2. Disable Wi-Fi and mobile data before install/first launch.
3. Install with `adb install -r`, launch `com.sortoria.game/.MainActivity`, and confirm the eight-card `edible_or_not` level renders without network.
4. Move a card, background/foreground the activity, and confirm interaction remains usable.
5. Complete the level, force-stop/relaunch, and confirm the saved best result remains readable.
6. Press system Back at the root and confirm the activity exits without a crash.

Physical-device performance, maximum platform font scale, interruption/update matrix, TalkBack evidence, and moderated playtest remain mandatory AND-02 gates; an emulator does not satisfy them.

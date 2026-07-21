# Доставка на мобильные и desktop-платформы

## Общий pipeline

1. Зафиксированная среда устанавливает lockfile dependencies.
2. Typecheck, unit, content/asset validation и web UI tests проходят до упаковки.
3. Vite создаёт production web bundle с platform composition.
4. Capacitor/Tauri sync/build создаёт platform artifact.
5. Artifact подписывается вне source tree, устанавливается через release-подобный канал и проходит smoke/device QA.
6. Checksums, version, content version и provenance сохраняются как release evidence.

Dev-server или browser prototype не считаются доказательством native release readiness.

## Android — первый релиз

- Capacitor native project генерируется/синхронизируется воспроизводимо; ручные native изменения документируются.
- Release artifact — подписанный Android App Bundle; QA также получает installable build из того же commit/config.
- Проверяются system Back, safe areas, status/navigation bars, font scale, audio focus, haptics, background/restore, low memory, обновление и offline first run.
- Permissions отсутствуют, пока feature и privacy review их не требуют.
- Orientation, minimum SDK, target SDK и supported form factors задаются как release policy.

`[Требует решения]` Android owner: application ID, min/target OS policy, portrait lock, phone/tablet/Chromebook support и signing key custody.

## iOS — следующий этап

- Общая app/core/content база переиспользуется; platform gaps оцениваются до обещания даты.
- Mac/Xcode, bundle ID, certificates/profiles и App Store Connect ownership готовятся в начале iOS milestone.
- Physical iPhone QA покрывает safe areas, gestures, interruptions, audio route, Dynamic Type и restore purchases при наличии.

`[Требует решения]` Product/release: минимальная iOS, iPad support и сроки создания Apple Developer assets.

iOS имеет приоритет сразу после стабильного Android-релиза. Windows выполняется после iOS и не должна задерживать мобильную последовательность.

## Windows — следующий этап

- Tauri упаковывает тот же web gameplay с desktop adapter.
- Keyboard, mouse, high-DPI, resize/min window, focus, audio и installer/update behavior — отдельные acceptance criteria.
- `[Требует решения]` Выбрать store/MSIX или подписанный standalone installer, code-signing owner и update channel.

## Версии

Пользовательская версия согласуется между stores; build number монотонен на платформе. Release notes связывают app version, commit, schema/content version и native dependency versions. Rollback не предполагает downgrade локальной schema без проверенной миграции.

## Секреты и окружения

- Signing keys, passwords и API tokens — в одобренном secret store с backup и минимум двумя уполномоченными владельцами.
- Dev/staging/prod identifiers и endpoints не смешиваются.
- Web bundle проверяется на отсутствие secrets и лишних source maps.
- SDK/permission changes проходят privacy и store disclosure review.

## Решения до production

Tech/release owners утверждают version matrix, application/bundle IDs, OS/form-factor/orientation policy, CI/signing flow, secret custody и distribution tracks. Подробные шаги публикации — в [store release plan](../operations/store-release-plan.md).

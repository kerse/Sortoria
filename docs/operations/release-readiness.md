# Готовность релиза

Этот checklist применяется к каждому release candidate. Статус подтверждается ссылкой на evidence, а не только отметкой.

## Владельцы

- `[Требует решения]` Product/release decision owner и его заместитель.
- `[Требует решения]` Google Play Console, Android signing key и secret backup owners.
- `[Требует решения]` Privacy/legal owner, support contact и security contact.
- `[Требует решения]` Editorial/fact/rights approvers.
- `[Требует решения]` QA sign-off и technical incident owner.
- Для будущих платформ: Apple Developer/App Store Connect и Windows signing/distribution owners.

## Product и контент

- Launch scope, аудитория, возраст, markets/languages и monetization утверждены.
- Все levels имеют editorial/fact/localization/rights approval.
- Tutorial, progression, settings, offline и purchase behavior соответствуют GDD.
- Support может идентифицировать app/content version и принять correction report.

## Build и security

- Release commit/tag, dependency lock и CI logs сохранены.
- Version/build numbers верны; artifact подписан утверждённым ключом.
- Dependency/license/vulnerability review выполнен по policy.
- В bundle нет secrets, debug endpoints, лишних permissions и development menus.
- Clean install и update from previous public version протестированы.

## Privacy и store compliance

- Фактические SDK, data flow, permissions и network traffic совпадают с privacy policy/store forms.
- Privacy/support URLs публичны, стабильны и доступны без приложения.
- Age/content rating, ads, purchases и target-audience declarations согласованы.
- OSS notices, asset attributions и consumer disclosures включены при необходимости.

## Quality evidence

- Automated suite зелёная; flake не скрыт повторным запуском без issue.
- Physical-device matrix и accessibility pass завершены.
- Crash/ANR/performance/bundle budgets выполнены.
- Нет blocker severity по утверждённой policy.
- Offline first run, corrupted storage, low storage, background/kill и rollback/update paths проверены.

## Operations

- Store listing/screenshots/release notes соответствуют точному build.
- Staged rollout %, длительность, stop/go owner и rollback steps утверждены.
- Dashboard/console alerts и часы наблюдения назначены, если telemetry включена.
- Без telemetry определён ручной канал feedback и частота просмотра console vitals/reviews.
- Известные проблемы и support responses подготовлены.
- Post-release review назначен.

## Go/no-go

Go дают независимо: product, editorial/rights, QA, tech, privacy и release owner. Любой владелец может остановить выпуск при несоответствии своей обязательной области. Исключение документирует риск, срок исправления и лицо, принявшее риск.

`[Требует решения]` Утвердить, кто имеет окончательный go/no-go, кто принимает исключения и какой канал используется в день релиза.

Последовательность публикации описана в [store release plan](store-release-plan.md), тестовые критерии — в [стратегии качества](../quality/test-strategy.md).

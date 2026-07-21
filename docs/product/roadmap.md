# Дорожная карта продукта

Roadmap задаёт результаты и ворота, а не календарные обещания. Оценки появляются после утверждения launch scope и состава команды.

## M0 — Product definition

Результат: команда может одинаково описать продукт и принять технические решения без скрытых продуктовых допущений.

- Утверждены product brief, GDD, UX flow, content/monetization/privacy strategy.
- Назначены product, editorial, art/UX, tech, QA и release owners.
- Утверждены vertical-slice pack и acceptance criteria.

Выходной gate: в блокирующих разделах нет безвладельных `[Требует решения]`.

## M1 — Technical foundation

Результат: минимальный production-каркас и один валидируемый уровень без platform lock-in.

- TypeScript/Vite app shell и чистый `game-core`.
- Content schema, validator и один вручную перенесённый уровень.
- Storage/platform ports, unit/content tests и web interaction harness.

Выходной gate: правила запускаются в Node без DOM; content validation падает на дефектных данных; решение описано в [архитектуре](../technical/architecture.md).

## M2 — Android vertical slice

Результат: один законченный пак на реальных Android-устройствах.

- Production tabletop, onboarding, error loop, result/replay/progression.
- Утверждённые visual/audio/haptic/accessibility states.
- Offline build, persistence migrations и lifecycle handling.
- Модерируемый playtest и устранённые interaction blockers.

Выходной gate: критерии vertical slice из [product brief](product-brief.md) и device gates из [test strategy](../quality/test-strategy.md) выполнены.

## M3 — Content-complete Android beta

Результат: весь launch-контент и release services готовы к закрытому тесту.

- Все паки прошли редакционную, factual, rights и localization QA.
- Privacy/data-safety declarations соответствуют фактическому build.
- Store assets, signing, crash reporting и support flow готовы.
- Closed testing имеет заранее заданные stop/go критерии.

## M4 — Public Android release

- Release candidate установлен из точного store artifact.
- Staged rollout и rollback procedure утверждены.
- Support, correction SLA и monitoring работают.

Выходной gate: выполнены [release readiness](../operations/release-readiness.md) и [store release plan](../operations/store-release-plan.md).

## M5 — Platform expansion

iOS и Windows получают отдельный discovery/gap audit, затем используют общий core/content/rendering там, где это подтверждено тестами. Приоритет после Android: сначала iOS, затем Windows. Они не должны задерживать Android launch.

## После подтверждения продукта — Content service

Только после проверки спроса и устойчивости подписной модели оцениваются удалённый каталог, доставка пачек без app update, CMS, server-side entitlement validation и более частый content cadence. Этот этап не является зависимостью первого Android-релиза.

Опциональный аккаунт, cloud save и межплатформенный доступ рассматриваются на этом или более позднем этапе. Обязательная регистрация не является целевым направлением.

Daily streaks, limited events, leaderboards и social layer не являются целевым развитием без отдельного пересмотра продуктовой стратегии.

## Планирование

`[Требует решения]` Владелец продукта: точное число launch-паков в пределах 6–8, уровни на пак и критерий будущего включения подписки.

`[Требует решения]` Руководитель разработки: состав команды, зависимости и метод оценивания.

`[Требует решения]` Владелец продукта: целевая дата или приоритет «качество/объём/срок» при конфликте.

`[Требует решения]` Release owner: география и длительность closed/staged rollout.

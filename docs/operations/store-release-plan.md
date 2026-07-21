# План публикации в stores

## Область первого релиза

Первый store — Google Play. App Store и Windows distribution проходят этот же процесс после отдельного platform gap audit; их аккаунты и signing не должны блокировать Android vertical slice.

## Этап 1 — аккаунты и идентичность

- Утвердить публичное имя Sortoria, application ID, publisher/legal entity.
- Назначить Play Console roles с least privilege и двумя account recovery owners.
- Создать signing/backup/recovery procedure.
- Зарезервировать privacy policy/support URLs и support email.

География первого Android-релиза — все доступные страны Google Play. Staged rollout по доле пользователей не ограничивает географическую цель и используется для контроля риска.

`[Требует решения]` Владелец продукта: финальное имя, publisher и default language страницы магазина.

## Этап 2 — listing и compliance

- App icon, feature graphic, phone screenshots и при поддержке tablet assets.
- Short/long description и release notes на каждом launch-языке.
- Target audience, content rating, ads, purchases, Data safety и app access forms.
- Privacy policy, support page, licences/attributions.
- Скриншоты снимаются с release-like build без вводящих в заблуждение функций.

## Этап 3 — testing tracks

1. **Internal:** install/signing/update, smoke и owner access.
2. **Closed:** целевая device/market cohort, feedback и заранее заданные exit metrics.
3. **Production staged rollout:** малый процент → наблюдение → расширение или halt.

`[Требует решения]` Release/product: требования Google Play к testing для конкретного account, размер cohort, страны, длительность и rollout percentages.

## Этап 4 — release candidate

- Заморозить app/content version; только blocker fixes через отдельный review.
- Собрать в CI, проверить подпись/provenance/checksum.
- Установить artifact из соответствующего Play track, пройти release readiness.
- Сверить listing/privacy forms с фактическими SDK/permissions.
- Получить go/no-go всех владельцев.

## Этап 5 — rollout и наблюдение

- До старта записать baseline и stop thresholds: crash/ANR, install/update failures, purchase failures и support signals.
- Назначить наблюдающего и время каждого решения расширить/halt.
- Store rollback обычно означает halt rollout и выпуск исправленной версии; нельзя рассчитывать на мгновенный downgrade уже обновившихся клиентов.
- Content-only correction также требует version, validation и approval.

`[Требует решения]` Product/tech/QA: численные stop/go thresholds и минимальное окно наблюдения.

## Этап 6 — после релиза

- Проверить production install, offline play, listing links и purchase/restore при наличии.
- Триажить reviews/support/content corrections по SLA.
- Провести review: фактические quality/product signals, incidents, store feedback и решение о следующем rollout/platform/content pack.

## Артефакты релиза

Хранятся: signed artifact/checksum, commit/tag, app/build/content/schema versions, CI logs, device report, approvals, store form snapshots, listing assets/text, dependency/licence report и incident/rollback notes.

## Решения до production

Product + release owner утверждают account ownership, testing/rollout plan и support SLA; глобальная география и 10 launch-языков уже приняты. Privacy/legal утверждает store declarations. Tech owner документирует signing recovery и artifact retention.

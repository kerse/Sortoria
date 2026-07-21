# Стратегия качества

## Цели

1. Сортировка всегда честна и воспроизводима.
2. Карточка остаётся управляемой при overlap, scroll, resize и platform interruption.
3. Прогресс переживает нормальные обновления и сбои storage.
4. Release artifact соответствует протестированному коду, контенту и privacy declarations.

## Уровни проверки

| Уровень | Что проверяет | Где |
| --- | --- | --- |
| Unit/property | state transitions, check, layout bounds, serialization/migrations | `game-core`, Node |
| Content/asset | schema, refs, sources, licences, locales, budgets | `game-content`, CI |
| Component/UI | render states, focus, accessible move, reduced motion | browser harness |
| Interaction/E2E | drag/drop/miss, overlap, auto-scroll, check/replay/resume/reset | Playwright |
| Native integration | Back, lifecycle, safe area, audio/haptics, storage, packaging | real/emulated platform |
| Editorial | truth, ambiguity, tone, translation, rights | human review |
| Playtest | comprehension, delight, difficulty, friction | physical devices/users |

Unit tests core не заменяют interaction tests, а browser emulation не заменяет физический телефон.

## Обязательные game/core сценарии

- Создание с deterministic seed; все карты в лотке, IDs/positions/z валидны.
- Move между любыми допустимыми контейнерами и обратно; неизвестные IDs отклоняются.
- Check недоступен при неполной раскладке.
- Первая правильная проверка и правильная повторная проверка дают утверждённые результаты.
- После ошибки изменение карты очищает stale feedback корректно.
- Completed state не меняется случайной командой.
- Round-trip serialization и миграции старых/corrupt/future documents безопасны.

## Interaction regression set

- Tap без движения не переносит карту; drag threshold стабилен для pointer types.
- Карта следует пальцу без скачка; исходник не создаёт «призрак».
- Drop работает в любой видимой части зоны/лотка, включая нижнюю границу.
- Drop вне цели возвращает карту; неоднозначный near-drop не угадывается.
- Overlapped card можно поднять; z-order не растёт до потери точности/overflow.
- Auto-scroll не отрывает карту; обычный page scroll остаётся возможным вне drag.
- Pointer cancel, lost capture, background и orientation не оставляют clone/active state.
- Resize/font scale/content length не выводят карту и controls за доступную область.

Это переносит в production проверенные риски прототипа, а не его конкретные селекторы/разметку.

## Accessibility и localization

- Полный уровень проходится keyboard и утверждённой touch/screen-reader альтернативой.
- Focus order и announcements корректны после move/check/modal/navigation.
- Цвет, звук, motion и haptic не являются единственным feedback.
- Reduced motion, mute и font scaling сохраняются.
- Pseudolocale/длинные строки не обрезают смысл и targets.

## Device matrix

Перед каждым Android release candidate минимум:

- одно поддерживаемое low-tier устройство на минимальной OS;
- одно mid-tier устройство на распространённой OS;
- одно актуальное устройство/high refresh;
- 360, 390 и 430 CSS-px эквиваленты; tablet/Chromebook только если заявлены;
- system font 100% и максимальный поддерживаемый размер;
- cold/warm start, offline, low storage, background/kill/restore и update from previous public build.

`[Требует решения]` QA + product: конкретные модели, минимальная OS, tablet/Chromebook policy и максимальный поддерживаемый font scale.

## Performance и reliability

Измеряются на нижней границе matrix: input latency/long tasks при drag, frame stability, cold start, memory, install/download size, crash-free sessions и Android ANR.

`[Требует решения]` Tech/QA/product: численные budgets и blocking thresholds. До их утверждения regression относительно зафиксированного vertical-slice baseline блокирует релиз, если заметна пользователю.

Web renderer начинается с воспроизводимого production-browser baseline (`UI-01`). Он блокирует browser regressions, но не заменяет physical evidence. Численные Android budgets применяются к exact Capacitor artifact и обязательны для `AND-02`, а не для начала production web renderer.

## Playtest

Vertical slice: минимум 5 участников целевой аудитории, реальные телефоны, prompt без объяснения управления. Фиксируются first action, time, checks, drag misses, requests for help, content disputes и желание продолжить. Повторяющийся blocker исправляется и перепроверяется.

Beta: `[Требует решения]` размер/география cohort, длительность, go/no-go метрики и канал feedback.

## Release gates

- Все automated checks зелёные на release commit.
- Нет P0/P1; `[Требует решения]` policy допустимых P2/P3.
- Content/editorial/rights sign-off завершён.
- Device matrix пройдена на точном store artifact.
- Network/permissions соответствуют data inventory.
- Upgrade, clean install, offline first run, backup/restore policy и rollback rehearsal проверены.

## Решения до production

QA lead назначает severity/triage policy, owners и evidence format. Product утверждает playtest/quality thresholds. Tech lead утверждает performance tooling и CI gating.

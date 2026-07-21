# План перехода от веб-прототипа к production-стеку

## Статус и область

Этот документ задаёт исполнимую последовательность миграции из [`prototypes/web-v1`](../../prototypes/web-v1/README.md) в production-структуру. Он следует принятой [архитектуре](architecture.md), [ADR 0001](../decisions/0001-capacitor-first.md), [roadmap](../product/roadmap.md) и [стратегии качества](../quality/test-strategy.md). Активная документация имеет приоритет над поведением прототипа; материалы в `docs/archive/web-prototype` — только исторический контекст.

План не предписывает копирование прототипа, не запускает миграцию и не расширяет первый релиз собственным backend, аккаунтом, remote catalog, cloud sync, подпиской, iOS или Windows.

Размер задач относительный: `XS` — локальное изменение, `S` — малая законченная задача, `M` — одна существенная подсистема, `L` — несколько согласованных частей, `XL` — milestone, требующий дальнейшей декомпозиции после spike.

## 1. Исходное состояние

### Что доказано прототипом

- Небольшой DOM/CSS-стол жизнеспособен: карточки имеют независимые координаты, умеренный rotation, overlap и z-order, не перестраивая соседей.
- Pointer Events покрывают mouse и эмулированный touch: threshold отличает tap от drag, pointer capture удерживает жест, visual clone остаётся под указателем, drop работает по всей видимой поверхности контейнера.
- Карточку можно переносить `лоток ↔ зона ↔ зона`; drop вне однозначной цели возвращает её без изменения состояния.
- `pointercancel`, `lostpointercapture`, background, orientation change и уход с экрана очищают transient drag state.
- При длинном 16-card столе проверен edge auto-scroll вверх и вниз; на ширинах 360/390/430 px нет горизонтального overflow.
- Check недоступен, пока лоток не пуст. Ошибка сохраняет раскладку и помечает отдельные карты, исправление убирает stale feedback, повторная успешная проверка завершает уровень.
- Последовательное открытие уровней, replay без ухудшения лучшего результата, reset с подтверждением и fallback при недоступном/corrupt storage проверены автоматизированно.
- Есть начальная проверка reduced motion, focus, text/icon feedback, контраста и минимальных touch targets.

Это доказательства направления и набор regression-сценариев, а не доказательство native readiness: тесты выполняются только в Chromium-окружении, прототип не собирался как Capacitor artifact и не проверялся на физическом Android-устройстве.

### Ограничения и технический долг

- Vanilla JavaScript без TypeScript strict, package boundaries, unit-test runner для чистых пакетов, lint/format policy и production build.
- [`app.js`](../../prototypes/web-v1/js/app.js) одновременно владеет navigation, DOM templates, game session, progress projection, focus и responsive layout; каждый state update заменяет `innerHTML` всего экрана.
- [`game.js`](../../prototypes/web-v1/js/game.js) мутирует state, зависит от `levels.js`, хранит UI-only `activeDrag` и `cardStatus`; domain events и serializable contract не выделены.
- Координаты сначала являются ratios с флагом `initial`, затем необратимо превращаются в CSS pixels. Resize только clamp-ит их, поэтому относительная композиция не сохраняется между размерами контейнера.
- z-index монотонно растёт без нормализации. Прототип не доказывает долгую сессию с большим числом поднятий.
- [`drag.js`](../../prototypes/web-v1/js/drag.js) использует module globals, напрямую обращается к DOM/window/navigator, вызывает vibration и меняет core-like state. Нет явного controller lifecycle/dispose.
- Drop tolerance, drag threshold и auto-scroll constants зашиты в код; near-drop эвристика не проверена на реальном touch hardware.
- [`storage.js`](../../prototypes/web-v1/js/storage.js) связан с `window.localStorage` и конкретным списком уровней. Future schema не сохраняется отдельно, миграций нет, invalid document сбрасывается без recoverable quarantine.
- [`levels.js`](../../prototypes/web-v1/js/levels.js) смешивает shipped strings, gameplay data, asset refs и runtime validator. В нём нет manifest/content version, locale catalogs и полного editorial/rights metadata из [content model](content-model.md).
- HTML string templates не экранируют контент как недоверенные данные; жёстко задан английский язык и имя прототипа Sortwise.
- Циклическое перемещение карты клавишей Enter — полезный smoke test, но не утверждённая доступная альтернатива из [UX flow](../design/ux-flow.md).
- Вибрация вызывается прямо из web input, звук отсутствует, settings не реализованы, browser history не моделирует Android system Back.
- Assets прототипа не имеют production-ready rights register, source/derived разделения, budget и locale-aware alt contract.
- Playwright-тесты часто импортируют внутренние модули страницы, мутируют state и зависят от CSS/data selectors. Это ускоряло prototype regression, но не является стабильным public test API.

### Reference по подсистемам

| Подсистема | Reference-файлы | Что извлечь |
| --- | --- | --- |
| Domain state/check | [`js/game.js`](../../prototypes/web-v1/js/game.js), [`tests/stage4.spec.js`](../../prototypes/web-v1/tests/stage4.spec.js), [`tests/stage6.spec.js`](../../prototypes/web-v1/tests/stage6.spec.js) | invariants контейнера, move/check phases, stale feedback, completed guard |
| Initial layout, bounds, overlap | [`js/game.js`](../../prototypes/web-v1/js/game.js), [`js/app.js`](../../prototypes/web-v1/js/app.js), [`tests/free-placement.spec.js`](../../prototypes/web-v1/tests/free-placement.spec.js) | deterministic scatter, независимые позиции, bounds, сохранение позиции при rerender |
| Pointer input/drop/scroll | [`js/drag.js`](../../prototypes/web-v1/js/drag.js), [`tests/stage5.spec.js`](../../prototypes/web-v1/tests/stage5.spec.js), [`tests/stage9.spec.js`](../../prototypes/web-v1/tests/stage9.spec.js) | threshold, capture, clone, drop policy, cancel paths, edge scroll |
| Screens/progression/check UI | [`js/app.js`](../../prototypes/web-v1/js/app.js), [`tests/stage1.spec.js`](../../prototypes/web-v1/tests/stage1.spec.js), [`tests/stage3.spec.js`](../../prototypes/web-v1/tests/stage3.spec.js), [`tests/stage6.spec.js`](../../prototypes/web-v1/tests/stage6.spec.js) | пользовательские переходы, unlock/replay/reset, neutral error loop |
| Persistence | [`js/storage.js`](../../prototypes/web-v1/js/storage.js), [`tests/stage7.spec.js`](../../prototypes/web-v1/tests/stage7.spec.js) | immediate completion save, best-result monotonicity, corrupt/unavailable fallback |
| Content и visuals | [`js/levels.js`](../../prototypes/web-v1/js/levels.js), [`js/card-visuals.js`](../../prototypes/web-v1/js/card-visuals.js), [`tests/levels.spec.js`](../../prototypes/web-v1/tests/levels.spec.js), [`tests/card-visuals.spec.js`](../../prototypes/web-v1/tests/card-visuals.spec.js) | validation cases, shape vocabulary, deployment-safe asset URLs |
| Visual/accessibility baseline | [`css/styles.css`](../../prototypes/web-v1/css/styles.css), [`tests/stage8.spec.js`](../../prototypes/web-v1/tests/stage8.spec.js), [`tests/stage9.spec.js`](../../prototypes/web-v1/tests/stage9.spec.js) | state visibility, reduced motion, focus, touch targets, mobile widths |

## 2. Целевое состояние

### Структура

Имена конкретных файлов могут уточниться на foundation, но ответственность каталогов фиксирована:

```text
apps/sortoria/
  src/
    app/                 composition, routes/screens, dependency wiring
    features/table/      DOM renderer, geometry, hit testing, Pointer Events
    features/progress/   application use cases and view models
    features/settings/   accessible preferences and persistence
    platform/ports/      storage, lifecycle, audio, haptics, telemetry contracts
    platform/web/        browser implementations and no-op adapters
    platform/capacitor/  Android/iOS implementations
    platform/tauri/      added only in Windows milestone
    assets/              shipped derivatives plus asset manifest
    test/                component/UI fixtures and test drivers
  e2e/                   Playwright black-box scenarios
  android/               only after the browser vertical slice gate
  ios/                   only after stable Android milestone
packages/
  game-contracts/src/    shared IDs, LevelDefinition, placement/version types
  game-contracts/test/   type/contract tests without DOM
  game-core/src/         pure state, commands, events, serializers/migrations
  game-core/test/        unit/property tests and fixtures
  game-content/src/      schema/types, loader and validation API
  game-content/content/  shipped manifest, packs, locales, asset refs
  game-content/editorial/ non-shipped sources/review/rights metadata
  game-content/test/     valid/invalid fixtures and validation tests
  design-tokens/src/     named tokens and platform-neutral exports
scripts/                 reproducible content/asset/release checks
```

Native folders могут быть generated/synced по выбранной Capacitor policy; ручные изменения должны быть минимальны и документированы.

### Границы зависимостей

```text
apps/sortoria ──▶ game-core ───────▶ game-contracts
      ├────────▶ game-content ─────▶ game-contracts
      ├────────▶ design-tokens
      └─ports──▶ web | Capacitor | Tauri adapters
```

- `game-core` не импортирует `game-content`, DOM, browser globals, storage, timers, Capacitor, Tauri, UI framework или SDK. Команда приложения передаёт валидированный `LevelDefinition` в core.
- `game-contracts` — leaf без runtime dependencies; он не импортирует core, content или app.
- `game-content` импортирует только shared types из `game-contracts`, не импортирует core/приложение и не хранит runtime session/progress. Циклическая зависимость запрещена.
- `design-tokens` не зависит от app/content и не содержит finished art.
- UI не вычисляет правильность, unlock или best result и не редактирует domain state напрямую.
- Platform adapters не проникают в renderer/core; ошибки возвращаются как типизированный результат и не ломают offline gameplay.
- Telemetry по умолчанию `no-op`; network, billing, entitlement и account adapters отсутствуют в первом этапе.

### Основные interfaces

Названия ориентировочные; точные signatures фиксирует задача `DEC-01`, а не этот документ.

```ts
type GameCommand =
  | { type: "card_moved"; cardId: CardId; destination: Placement }
  | { type: "check_requested" }
  | { type: "restart_requested" };

type CommandResult = {
  state: GameState;
  events: readonly DomainEvent[];
};

interface GameCore {
  createSession(level: LevelDefinition, seed: Seed): GameState;
  dispatch(state: GameState, level: LevelDefinition, command: GameCommand): CommandResult;
  restoreSession(document: unknown, level: LevelDefinition): RestoreResult;
}

interface ContentRepository {
  loadManifest(locale: Locale): Promise<ContentResult>;
  loadLevel(levelId: LevelId, locale: Locale): Promise<LevelResult>;
}

interface TableGeometry {
  toViewport(placement: Placement, surface: SurfaceMetrics): ViewPosition;
  toPlacement(pointer: ViewPoint, card: CardMetrics, surface: SurfaceMetrics): Placement;
  resolveDrop(point: ViewPoint, targets: readonly TargetMetrics[]): DropResolution;
}

interface ProgressStore {
  load(): Promise<LoadResult<ProgressDocument>>;
  save(document: ProgressDocument): Promise<SaveResult>;
  reset(): Promise<SaveResult>;
}

interface LifecyclePort { subscribe(listener: LifecycleListener): Unsubscribe; }
interface AudioOutput { play(cue: AudioCue): Promise<void>; suspend(): Promise<void>; }
interface Haptics { emit(cue: HapticCue): Promise<void>; }
```

Serializable state содержит только domain-данные: level/content version, phase, checks, placements, stable feedback и при принятой policy session metadata. `pointerId`, DOM element, clone, viewport pixels, animation и pending haptic не сериализуются. UI transient state хранится в table controller.

## 3. Вертикальный срез

Минимальный production vertical slice — один вручную перенесённый уровень `edible_or_not` как технически простой кандидат: 2 зоны, 8 text cards, без переноса visual assets. Его содержимое проходит обычный editorial review; если уровень не утверждён, заменяется эквивалентным 2-zone/6–8-card уровнем без расширения технического scope. Остальные семь уровней и все prototype assets остаются reference.

Срез включает:

- запуск production web shell непосредственно в первый уровень или через минимальный test entry;
- deterministic initial scatter, свободные container-local координаты, overlap и z-order;
- mouse/touch Pointer Events: tray/zone/zone/tray, tap threshold, miss return, cancel и resize;
- доступное перемещение без drag по утверждённому паттерну;
- incomplete → check with errors → correction → completed, result и replay;
- один locale по умолчанию плюс pseudolocale fixture для проверки контракта; 10 release-переводов не входят в срез;
- versioned local progress/settings, corrupt/future-version fallback и одна fixture-миграция;
- no-op telemetry, audio/haptics ports; один короткий cue/haptic можно подключить только после core loop;
- Capacitor Android artifact, установленный на физическое low-tier и mid-tier устройство, только после web gate.

Объективный gate готовности:

1. `game-core` typecheck/tests выполняются в Node без DOM/browser globals.
2. Единственный уровень проходит schema, reference, locale и editorial/rights validation; build содержит только его утверждённые shipped data/assets.
3. Все команды одинаково воспроизводимы при одном seed; serialization round-trip не меняет domain state.
4. На 360/390/430 CSS px все карты остаются достижимы, нет horizontal overflow, Check не перекрывает поверхность; resize не меняет контейнер и сохраняет относительное размещение в допустимых пределах.
5. Mouse, эмулированный touch и физический Android touch проходят move/miss/cancel/scroll/check/replay; active drag не остаётся после background, Back или rotation policy event.
6. Полный уровень проходится keyboard и утверждённой screen-reader/touch альтернативой, без зависимости от цвета, звука или motion.
7. Cold start и первый запуск offline работают; corrupt storage не блокирует игру, future version не перезаписывается.
8. Spike с 18 worst-case cards и максимальными visual dimensions выполняет утверждённый performance budget на нижней границе device matrix.
9. Пять модерируемых участников выполняют критерии vertical slice из [product brief](../product/product-brief.md).

## 4. Последовательность и задачи

### Foundation и contracts

#### DEC-01 — Зафиксировать foundation contracts (`S`)

- **Статус:** выполнено 2026-07-20; решения: [ADR 0002](../decisions/0002-foundation-toolchain-and-runtime.md), [ADR 0003](../decisions/0003-logical-coordinate-contract.md), [type-only proof](examples/core-contracts.ts).

- **Результат:** короткие ADR/technical notes фиксируют package manager/workspace, поддерживаемые версии, UI approach, core update model, coordinate/rounding contract, runtime validator и test runners.
- **Файлы/области:** `docs/decisions/`, [architecture.md](architecture.md), будущие root toolchain files.
- **Зависимости:** нет.
- **Приёмка:** нет циклов зависимостей; определено, какие координаты сериализуются и как ведут себя resize/container transfer; signatures core можно тестировать без UI.
- **Тесты:** архитектурный review и proof-of-concept typecheck imports без DOM.
- **Нельзя:** пересматривать Capacitor-first, выбирать Canvas без spike, добавлять backend/account/billing.
- **Параллельность:** review content contract и device inventory можно вести параллельно; `FND-01`, `CORE-01`, `CNT-01` ждут решения своих частей.

#### FND-01 — Workspace и воспроизводимый toolchain (`M`)

- **Статус:** выполнено 2026-07-20; независимый review gate — 9.2/10.

- **Результат:** root workspace, один lockfile, pinned Node/package manager/TypeScript/Vite, strict base config, lint/format/test/build scripts.
- **Файлы/области:** root manifests/configs, `apps/sortoria`, `packages/*`, `scripts/`.
- **Зависимости:** `DEC-01`.
- **Приёмка:** clean install и одинаковые root commands собирают пустые packages/app; forbidden imports ловятся статически.
- **Тесты:** clean-install smoke, typecheck, lint, package-boundary check.
- **Нельзя:** переносить prototype source/config, добавлять Capacitor/Tauri, production content или SDK.
- **Параллельность:** после создания skeleton параллелен `CNT-01`, `TOK-01`, `APP-01`.

#### FND-02 — CI foundation gates (`S`)

- **Статус:** выполнено 2026-07-20; независимый review gate — 9.5/10.

- **Результат:** CI выполняет install, typecheck, unit, content validation, browser build и Playwright smoke с сохранением failure artifacts.
- **Файлы/области:** CI config, root scripts, `scripts/README.md`.
- **Зависимости:** `FND-01`; расширяется последующими задачами.
- **Приёмка:** намеренно дефектные type/content/test fixtures завершают pipeline ошибкой; повторный запуск не скрывает flake.
- **Тесты:** проверочный CI run на branch/PR и локальный эквивалент команд.
- **Нельзя:** signing secrets, store upload, release automation.
- **Параллельность:** параллелен feature-работе после стабильных root commands.

#### TOK-01 — Минимальные design tokens (`S`)

- **Статус:** выполнено 2026-07-20; после исправлений независимый review gate — 9.4/10.

- **Результат:** platform-neutral tokens для цвета, type, spacing, radius, elevation, z layers, duration и reduced motion, достаточные для среза.
- **Файлы/области:** `packages/design-tokens/src`, app theme adapter.
- **Зависимости:** `FND-01`, утверждённый минимум из [art direction](../design/art-direction.md).
- **Приёмка:** app импортирует именованные tokens; state contrast и reduced-motion overrides заданы без prototype literals.
- **Тесты:** export/type smoke, contrast checks для фактически использованных пар.
- **Нельзя:** переносить весь CSS или prototype art, финализировать launch asset system.
- **Параллельность:** параллелен core/content.

### Content и чистое ядро

#### CNT-01 — Schema и validator (`M`)

- **Статус:** выполнено 2026-07-20; независимый review gate — 9.4/10.

- **Результат:** versioned `ContentManifest/Pack/Level/Category/Card/Visual`, shipped/editorial separation и CLI/API validation согласно [content model](content-model.md).
- **Файлы/области:** `packages/game-content/src`, `packages/game-content/test/fixtures`, `scripts/`.
- **Зависимости:** `DEC-01`, `FND-01`.
- **Приёмка:** unknown/duplicate IDs, broken refs/keys/assets, unsupported versions, empty categories, missing answer/explanation/editorial fields и unsafe paths отклоняются с точным location.
- **Тесты:** valid golden fixture, по одной минимальной invalid fixture на rule, deterministic manifest/checksum snapshot.
- **Нельзя:** импортировать все prototype levels, доказывать factual truth схемой, включать private proof в bundle.
- **Параллельность:** параллелен `CORE-01` после согласования общего `LevelDefinition`.

#### CNT-02 — Один вручную перенесённый уровень (`S`)

- **Статус:** выполнено 2026-07-20; после human editorial sign-off независимый review gate — 9.7/10.
- **Результат:** только vertical-slice pack/level и default-locale strings вручную выражены в новой схеме; editorial metadata хранится отдельно.
- **Файлы/области:** `packages/game-content/content`, `packages/game-content/editorial`, fixtures.
- **Зависимости:** `CNT-01`, editorial approval кандидата.
- **Приёмка:** diff с prototype просмотрен поле за полем; единственный ответ каждой карты подтверждён; bundle audit показывает один level и отсутствие prototype visual assets.
- **Тесты:** schema/ref/locale/content checksum, human factual/editorial/rights sign-off.
- **Нельзя:** copy/paste всего `levels.js`, перенос остальных уровней/assets, автоматический перевод 10 locale как approved content.
- **Параллельность:** после schema параллелен core/rendering fixtures.

#### CORE-01 — Session state и deterministic placement (`M`)

- **Статус:** выполнено 2026-07-20; после исправлений независимый review gate — 9.6/10.
- **Результат:** pure create/restart/move model с одним container на карту, container-local placement, bounded rotation, z-order normalization и deterministic seed.
- **Файлы/области:** `packages/game-core/src/session`, `packages/game-core/test`.
- **Зависимости:** `DEC-01`, `FND-01`, согласованный `LevelDefinition` из `CNT-01`.
- **Приёмка:** неизвестные IDs/containers отклоняются типизированно; move не меняет siblings; completed state защищён; после многих lifts z-order остаётся валиден.
- **Тесты:** table-driven unit и property tests для 1–18 cards, command determinism, bounds/normalization, invalid input.
- **Нельзя:** DOMRect/CSS px, pointer state, rendering status, storage или platform imports.
- **Параллельность:** параллелен validator и tokens после contract freeze.

#### CORE-02 — Check/error/completion и progression rules (`M`)

- **Статус:** выполнено 2026-07-20; независимый review gate — 9.5/10.
- **Результат:** pure check commands/events, incomplete guard, error correction, completion/replay и monotonic best-result reducer.
- **Файлы/области:** `packages/game-core/src/check`, `packages/game-core/src/progress`, tests.
- **Зависимости:** `CORE-01`; labels/reward остаются presentation/policy, не hard-code до product decision.
- **Приёмка:** первая/повторная проверка различимы без потери раскладки; move очищает только относящийся к карте stale feedback; replay не ухудшает best result; unlock следует pack order.
- **Тесты:** unit/property state-machine tests, repeated/out-of-order command tests.
- **Нельзя:** раскрывать ответы через UI policy, внедрять hints/rewards/undo до утверждения, записывать storage из core.
- **Параллельность:** параллелен `UI-01/APP-01` на mock core interface.

#### CORE-03 — Serialization и migrations (`M`)

- **Статус:** выполнено 2026-07-20; после исправлений независимый review gate — 9.6/10.
- **Результат:** versioned codecs/migrations для progress, settings и — только при утверждённой policy — unfinished session.
- **Файлы/области:** `packages/game-core/src/persistence`, versioned fixtures.
- **Зависимости:** `CORE-01`, `CORE-02`, persistence policy для unfinished session.
- **Приёмка:** sequential/idempotent migrations; corrupt document даёт recoverable result; unknown future version не перезаписывается; removed/aliased level IDs обрабатываются policy.
- **Тесты:** round-trip/property tests, fixtures old/current/corrupt/future, interrupted-save simulation at adapter level.
- **Нельзя:** читать `localStorage`, молча reset/overwrite future data, вводить cloud schema.
- **Параллельность:** progress codec можно делать параллельно UI; unfinished-session часть ждёт product policy.

### App shell, renderer и input

#### APP-01 — Vite/TypeScript application shell (`S`)

- **Статус:** выполнено 2026-07-20; после исправлений независимый review gate — 9.6/10.
- **Результат:** production entry/composition, error boundary/fallback, locale/theme bootstrap и test harness без gameplay duplication.
- **Файлы/области:** `apps/sortoria/src/app`, Vite app files.
- **Зависимости:** `FND-01`, UI approach из `DEC-01`.
- **Приёмка:** dev и production build запускаются с injected ports; app imports packages только через public APIs; offline static assets resolve under non-root base path.
- **Тесты:** build smoke, boot test, subpath asset test, dependency-boundary test.
- **Нельзя:** копировать `index.html/app.js`, добавлять native wrapper или full navigation.
- **Параллельность:** параллелен core/content/tokens.

#### UI-01 — Renderer performance/geometry spike (`M`)

- **Статус:** выполнено 2026-07-20; после уточнения browser/Android gates независимый review gate — 9.7/10.
- **Результат:** измеряемый HTML/CSS prototype внутри production harness с 18 worst-case overlapping cards, font scaling, resize и auto-scroll; baseline/report фиксируют инструменты и числа.
- **Файлы/области:** `apps/sortoria/src/features/table/spike`, test fixture/report в `docs/technical/` или `docs/quality/`.
- **Зависимости:** `APP-01`, минимальный `TOK-01`, coordinate draft `DEC-01`; physical device/budget policy относится к `AND-02` и не блокирует browser renderer spike.
- **Приёмка:** воспроизводимый production-browser trace фиксирует baseline и geometry invariants на 360/390/430 px и max-font fixture; desktop trace разрешает реализацию DOM renderer, но не считается physical Android evidence и не закрывает Android performance gate.
- **Тесты:** scripted drag trace, long tasks/frame stability/memory, 360 px + max font, overlap/top-card retrieval.
- **Нельзя:** превращать spike в production renderer без cleanup, переходить на Canvas/PixiJS по ощущению, использовать все assets.
- **Параллельность:** параллелен pure core/content; фиксирует исходный DOM renderer для web slice, а смена renderer требует измерений и ADR.

#### UI-02 — Production tabletop renderer (`L`)

- **Статус:** выполнено 2026-07-20; после исправлений независимый review gate — 9.4/10.
- **Результат:** declarative table/cards/zones/tray renderer и geometry adapter отображают core state, не владея правилами.
- **Файлы/области:** `apps/sortoria/src/features/table/rendering`, component/UI tests.
- **Зависимости:** `CORE-01`, `APP-01`, `TOK-01`, успешный `UI-01`/renderer ADR.
- **Приёмка:** stable card identity сохраняется при state update; все cards bounded/reachable; overlap и z-order видимы; resize round-trip сохраняет относительную композицию; content strings не вставляются как raw HTML.
- **Тесты:** component tests для states/shapes/focus, visual/layout checks 360/390/430, pseudolocale/font scale/reduced motion.
- **Нельзя:** вычислять answer/unlock, сохранять viewport pixels в core, копировать prototype CSS целиком.
- **Параллельность:** внутренне делится на geometry и semantic components после interface freeze.

#### INP-01 — Pointer Events и drag/drop controller (`L`)

- **Статус:** выполнено 2026-07-20; после исправления async cancellation race независимый review gate — 9.4/10.
- **Результат:** disposable controller с pointer capture, threshold, visual layer, hit testing, return animation, cancel/recovery и throttled feedback ports.
- **Файлы/области:** `apps/sortoria/src/features/table/input`, integration tests.
- **Зависимости:** `UI-02`, core move command; можно начинать на harness после `UI-01`.
- **Приёмка:** mouse/touch/stylus policy едина; tap не move; drag не вызывает случайный scroll; miss/ambiguous near-drop не угадывается; cancel/background/navigation оставляют устойчивый state и чистый DOM.
- **Тесты:** migrated stage5/free-placement scenarios, multi-pointer rejection, lost capture, visibility/lifecycle, fast/slow routes, lower tray edge.
- **Нельзя:** native HTML DnD, прямой `navigator.vibrate`, module-global singleton без dispose, запись transient pointer data в core.
- **Параллельность:** auto-scroll и cancel lifecycle можно делать параллельно после controller contract.

#### INP-02 — Coordinates, resize, overlap и z-order hardening (`M`)

- **Статус:** выполнено 2026-07-20; после закрытия touch/orientation/randomized-overlap пробелов независимый review gate — 9.5/10.
- **Результат:** законченный conversion/clamp/transfer contract, ResizeObserver handling, z compaction и recovery перекрытой карты.
- **Файлы/области:** core placement helpers, table geometry/input, property/E2E tests.
- **Зависимости:** `CORE-01`, `UI-02`, `INP-01`.
- **Приёмка:** repeated resize/orientation/container transfer не меняют смысл placement; 10 000 lifts не создают overflow/precision issue; каждая перекрытая карта поднимается touch/focus.
- **Тесты:** property sequences, resize loops, randomized overlap, 16–18-card Playwright and physical-device cases.
- **Нельзя:** «лечить» overlap fixed slots, полагаться только на CSS clamp, менять container при resize.
- **Параллельность:** property tests параллельны E2E; интеграция последовательна с input.

### Пользовательский цикл и adapters

#### PLAT-01 — Ports и web adapters (`M`)

- **Статус:** выполнено 2026-07-20; после исправления interrupted-first-write recovery независимый review gate — 9.5/10.
- **Результат:** ProgressStore/Lifecycle/Audio/Haptics/Telemetry ports; browser storage/lifecycle и no-op media/telemetry implementations.
- **Файлы/области:** `apps/sortoria/src/platform/ports`, `platform/web`, composition tests.
- **Зависимости:** `APP-01`, `CORE-03` для storage codec.
- **Приёмка:** adapter failures типизированы и gameplay продолжается in-memory; сохранение atomic насколько позволяет platform; lifecycle отменяет drag до save stable state.
- **Тесты:** unavailable/quota/corrupt/future storage, event subscribe/unsubscribe, background/foreground, no-network boot.
- **Нельзя:** делать browser API частью core, подключать analytics/crash SDK, account/cloud storage.
- **Параллельность:** port interfaces параллельны renderer; persistence adapter ждёт codec.

#### FLOW-01 — Check/error/completion loop (`M`)

- **Статус:** выполнено 2026-07-20; после добавления Next/focus/policy/input gates независимый review gate — 9.4/10.
- **Результат:** UI связывает core commands/events с readiness, error count/status, correction, completion, explanation, replay/next contract.
- **Файлы/области:** app gameplay feature, result view, UI/E2E tests.
- **Зависимости:** `CORE-02`, `UI-02`, `CNT-02`.
- **Приёмка:** Check только при пустом лотке; error не двигает карты и не раскрывает неутверждённые hints; feedback не только цветом; completed table не принимает move; replay сохраняет best result.
- **Тесты:** migrated stage6 scenarios, focus/announcement tests, repeated check/replay.
- **Нельзя:** фиксировать неутверждённые названия `Perfect/Solved`, reward/hint/explanation timing как product decision.
- **Параллельность:** result presentation параллелен input после event contract.

#### NAV-01 — Navigation, onboarding и settings (`L`)

- **Статус:** выполнено 2026-07-20; после исправления real-history Back и modal focus containment независимый review gate — 9.5/10.
- **Результат:** утверждённые first-run/levels/game/result/settings flows, system/browser Back policy, restart/reset confirmations и context onboarding.
- **Файлы/области:** `apps/sortoria/src/app`, `features/progress`, `features/settings`.
- **Зависимости:** `APP-01`, `FLOW-01`, `PLAT-01`; entry/onboarding/resume/settings decisions из [UX flow](../design/ux-flow.md).
- **Приёмка:** modal → level → root Back order; no account/permission before play; reset удаляет только owned data; settings применяются до первого cue/animation; focus восстанавливается.
- **Тесты:** route/history/system-Back contract, first/repeat launch, modal focus trap, reset/restart, storage failure.
- **Нельзя:** буквально переносить prototype Start screen/history, добавлять push/account, сохранять unfinished session без policy.
- **Параллельность:** settings UI и navigation state machine можно вести параллельно после contracts.

#### A11Y-01 — Полная доступная альтернатива drag (`L`)

- **Статус:** выполнено 2026-07-20; после исправления completion semantics, target sizes, pseudolocale и фиксации UX baseline независимый review gate — 9.5/10.
- **Результат:** утверждённый card → Move → destination flow для keyboard/touch assistive technology, semantics и announcements.
- **Файлы/области:** table accessible controls, app focus manager, a11y tests/docs.
- **Зависимости:** `UI-02`, `FLOW-01`, UX-решение accessible pattern.
- **Приёмка:** весь уровень без точного drag/цвета/звука; screen reader сообщает card/container/state/actions; focus не теряется при move/check/modal/render; targets ≥44×44 CSS px при поддерживаемом font scale.
- **Тесты:** keyboard black-box, automated accessibility scan, TalkBack manual script на Android, reduced motion/high font/pseudolocale.
- **Нельзя:** считать prototype cycle-on-Enter финальным UX, делать ARIA drag/drop единственным способом, полагаться только на scanner.
- **Параллельность:** semantics параллельны pointer work, финальная интеграция после renderer.

#### AV-01 — Audio и haptics (`S`)

- **Статус:** выполнено 2026-07-21; после runtime wiring, persisted mute и adapter containment независимый review gate — 9.4/10.
- **Результат:** события domain/UI отображаются в минимальные cues через ports с mute/haptics settings, rate limiting и lifecycle pause.
- **Файлы/области:** app feedback mapping, web/Capacitor adapters, approved assets.
- **Зависимости:** `PLAT-01`, `FLOW-01`, решения минимального cue set из [audio direction](../design/audio-direction.md).
- **Приёмка:** unsupported/muted adapter silent; fast drag не создаёт очередь; feedback полностью понятен без cue; background останавливает audio.
- **Тесты:** mapping/rate-limit unit, mute persistence, Android audio focus/haptic physical checks.
- **Нельзя:** фоновая музыка без scope decision, прямые platform calls из input, неутверждённые/licence-less assets.
- **Параллельность:** asset production параллельна UI после cue brief; не блокирует core slice.

### Regression, Android и последующие этапы

#### E2E-01 — Перенести Playwright-регрессии (`M`)

- **Статус:** выполнено 2026-07-21; после real-namespace Reset и recursive audit gate независимый review gate — 9.5/10.
- **Результат:** production E2E suite выражает проверенные risks через stable roles/test IDs и публичный test driver только там, где black-box setup невозможен.
- **Файлы/области:** `apps/sortoria/e2e`, test fixtures/helpers; prototype tests остаются неизменным reference.
- **Зависимости:** переносится инкрементально с `UI-02`, `INP-01`, `FLOW-01`, `NAV-01`, `A11Y-01`.
- **Приёмка:** матрица ниже закрыта; тесты не импортируют private production modules из browser page; каждый skipped prototype case имеет issue/reason/target gate.
- **Тесты:** сами migrated scenarios запускаются в Chromium; критические semantics/layout дополнительно в Firefox/WebKit, если выбранная CI matrix это поддерживает.
- **Нельзя:** копировать selectors/тайминги без проверки смысла, сохранять all-eight-level test, использовать `waitForTimeout` как основной sync.
- **Параллельность:** каждый набор переносится вместе с feature; финальный audit последовательный перед web gate.

#### AND-01 — Capacitor Android shell (`M`)

- **Статус:** реализовано 2026-07-21, но acceptance gate **не пройден**; повторный независимый review — 8.9/10. Debug APK/release-like AAB, sync/build policy, adapters и CI подтверждены, однако exact-APK native smoke отсутствует из-за отключённой firmware virtualization и отсутствия подключённого устройства. По явному решению product owner Кирилла от 2026-07-21 дальнейшие задачи разрешено выполнять без изменения этого статуса; это исключение не считается доказательством Android readiness.
- **Результат:** воспроизводимый Capacitor sync/build, Android project policy, application ID/versioning, safe-area/system-bars/Back/lifecycle/storage adapters.
- **Файлы/области:** app Capacitor config, `apps/sortoria/android`, platform adapters, delivery docs.
- **Зависимости:** web vertical slice gate (`CNT-02`–`E2E-01`), Android IDs/OS/orientation/signing ownership из [mobile delivery](mobile-delivery.md).
- **Приёмка:** debug и release-like unsigned/signed-as-appropriate artifact строятся из clean checkout; offline install/first run; permissions/network inventory пусты либо объяснены.
- **Тесты:** build/sync drift check, emulator smoke, system Back/safe area/lifecycle/storage update.
- **Нельзя:** начинать iOS, хранить signing secret в Git, маскировать web defects native code, добавлять plugins без need/privacy review.
- **Параллельность:** release account/signing preparation параллельна web slice; native integration начинается после web gate.

#### AND-02 — Physical Android vertical-slice gate (`L`)

- **Статус:** подготовительная реализация завершена 2026-07-21 и получила независимую оценку 9.2/10, но acceptance gate **не пройден**. Exact QA artifact, device/evidence tooling и численные budgets готовы; отсутствуют обязательные physical low/mid/current runs, TalkBack/Perfetto evidence и модерируемый playtest с пятью участниками. По явному решению product owner Кирилла от 2026-07-21 разрешён переход к `CNT-03`; это исключение не считается доказательством G4 Android readiness.
- **Результат:** один exact artifact проходит device matrix, performance, offline/lifecycle/storage/update и модерируемый playtest; evidence сохранён.
- **Файлы/области:** quality reports/evidence, device scripts, defect fixes в соответствующих features.
- **Зависимости:** `AND-01`, `UI-01`, complete vertical slice.
- **Приёмка:** выполнены девять критериев среза; нет interaction blocker; regression against measured baseline отсутствует; playtest criteria из product brief выполнены.
- **Тесты:** low/mid/current devices, max font, background/kill/call-like interruption, low storage, corrupt data, update fixture, 18-card stress.
- **Нельзя:** принимать browser emulation за physical evidence, расширять content scope до закрытия blockers.
- **Параллельность:** разные устройства/аудит accessibility можно проверять параллельно на одном artifact.

#### CNT-03 — Launch content/asset pipeline (`XL`, декомпозировать)

- **Результат:** после vertical slice — 6–8 утверждённых паков, 10 locale, source/rights register, derived asset pipeline и correction workflow.
- **Файлы/области:** `packages/game-content`, app assets, scripts, editorial evidence.
- **Зависимости:** `AND-02`, утверждённый launch volume/workflow/localization format/asset budgets.
- **Приёмка:** каждый pack проходит schema, factual, ambiguity, localization, rights, device и bundle budgets; semantic changes имеют progress policy.
- **Тесты:** full content validation, pseudolocale + 10 locale layout sampling, asset integrity/budget, human sign-offs.
- **Нельзя:** массово импортировать playtest bank, считать AI output approved, добавлять remote catalog/CMS backend.
- **Параллельность:** packs/locales/assets параллельны при независимых owners; shared schema/pipeline changes сериализуются.

#### REL-01 — Android beta и release hardening (`XL`, декомпозировать)

- **Результат:** content-complete beta, release candidate и staged Google Play rollout по [release readiness](../operations/release-readiness.md) и [store plan](../operations/store-release-plan.md).
- **Файлы/области:** app/release config, docs/evidence, store assets outside code as appropriate.
- **Зависимости:** `CNT-03`, stable Android slice, owners/accounts/signing/privacy/support.
- **Приёмка:** exact store artifact проходит CI/device/update/offline/accessibility; declarations совпадают с network/SDK/permissions; go/no-go owners подписали evidence.
- **Тесты:** full suite, previous-public-version upgrade, clean install, rollout stop/rollback rehearsal.
- **Нельзя:** одновременно включать подписку, remote catalog или account; обещать iOS/Windows parity без gap audit.
- **Параллельность:** listing/localization/support readiness параллельны final engineering, но RC gate единый.

#### MON-01 — Подписка после отдельного gate (`XL`)

- **Результат:** только после доказанного catalog/cadence — отдельные product/technical/privacy ADR, billing/entitlement/offline grace/restore и store QA.
- **Файлы/области:** будущие ports/adapters/backend decision; [monetization](../product/monetization.md).
- **Зависимости:** публичный Android baseline и выполненные критерии включения подписки.
- **Приёмка:** бесплатные launch packs остаются offline; purchase/restore/failure/refund flows и privacy reviewed.
- **Тесты:** store sandbox, entitlement expiry/grace/offline/restore, failure injection.
- **Нельзя:** входить в foundation/vertical slice/первый public release, требовать собственный аккаунт.
- **Параллельность:** не планировать на critical path первого релиза.

#### IOS-01 — iOS expansion (`XL`, декомпозировать)

- **Результат:** после стабильного Android — platform gap audit, Capacitor iOS adapters, signing/distribution и physical iPhone acceptance.
- **Файлы/области:** iOS native project/adapters/delivery docs.
- **Зависимости:** Android public baseline, Apple ownership/policies.
- **Приёмка:** common core/content/rendering переиспользованы; safe areas/gestures/Dynamic Type/audio/lifecycle проходят exact artifact QA.
- **Тесты:** iPhone matrix, update/offline/interruption, App Store pipeline.
- **Нельзя:** задерживать Android, считать Android evidence достаточным, начинать Windows раньше.
- **Параллельность:** account/certificate prep допустима раньше; implementation после Android.

#### WIN-01 — Windows/Tauri expansion (`XL`, декомпозировать)

- **Результат:** после iOS — Tauri composition, desktop input/window/storage/audio adapters и выбранная distribution/update policy.
- **Файлы/области:** Tauri project/adapters/release docs.
- **Зависимости:** `IOS-01`, Windows signing/distribution decision.
- **Приёмка:** keyboard/mouse, high-DPI, resize/min size, focus, installer/update и offline проходят Windows matrix.
- **Тесты:** desktop E2E, installer/update, corrupted storage, signed artifact smoke.
- **Нельзя:** добавлять Tauri imports в core/content, считать web browser build Windows release.
- **Параллельность:** discovery можно подготовить после Android; implementation следует после iOS.

## 5. Стратегия переноса модулей

| Prototype artifact | Действие | Production destination/правило |
| --- | --- | --- |
| `index.html` | **rewrite** | минимальный Vite entry; сохранить viewport/safe-area intent, не разметку |
| `css/styles.css` | **preserve as reference + rewrite** | сначала tokens и semantic components; переносить только проверяемые state/layout invariants |
| `js/app.js` | **discard architecture, rewrite features** | разнести composition, navigation, table, progress, settings; не использовать raw HTML templates |
| `js/game.js` | **rewrite from invariants** | pure typed core commands/events; убрать DOM/UI transient state и неявную мутацию до выбора model |
| `js/drag.js` | **rewrite** | scoped controller + geometry + ports; сохранить threshold/capture/cancel/drop/scroll scenarios |
| `js/storage.js` | **rewrite** | pure codecs/migrations в core + async ProgressStore adapters; не связывать validation с текущим каталогом |
| `js/levels.js` | **discard catalog, adapt validation ideas** | новая versioned schema; вручную перенести один level, остальные не копировать |
| `js/card-visuals.js` | **adapt contract only** | typed Visual/asset manifest/focal point/alt; hard-coded flag map и DOM HTML discard |
| `assets/**` | **preserve as reference** | в vertical slice не переносить; каждый будущий asset проходит rights/budget pipeline |
| `tests/*.spec.js` | **adapt by risk** | переносить assertions/invariants, не private imports, selectors, exact prototype styling или all-level content signature |
| `package*.json`, Playwright config | **discard/recreate** | единый workspace/toolchain и production browser matrix |

Feature-перенос выполняется вертикально: зафиксировать invariant → написать core/component test → реализовать минимальный production behavior → перенести black-box regression → проверить на целевом размере/устройстве. Prototype остаётся рядом для сравнительного запуска, но production module не импортирует файлы из `prototypes/`.

### Матрица переноса Playwright

| Prototype tests | Перенос |
| --- | --- |
| `free-placement`, `stage4` | core property/unit: container/position/order; UI: bounds, stable identity, no sibling reflow |
| `stage5`, mobile часть `stage9` | production E2E: pointer threshold/capture, clone tracking, drop/miss, cancel, lifecycle, scroll |
| `stage6` | core state-machine + black-box check/error/correction/result/replay |
| `stage7` | codec/adapter unit + E2E reload/corrupt/reset/update; добавить future version и interrupted write |
| `stage1`, `stage3` | navigation/progression E2E после утверждения production UX; не сохранять literal Start screen/8-level expectations |
| `stage8`, accessibility часть `stage9` | component/layout/a11y tests с production tokens; exact prototype colors/durations не переносить |
| `levels`, `card-visuals` | schema/asset tests на одном level и invalid fixtures; exact eight-level signature и reviewed prototype atlas оставить архивной регрессией |

Prototype suite остаётся runnable до закрытия Android vertical slice, чтобы не потерять поведенческий reference. После этого её можно перевести в non-blocking archive job или запускать вручную; удаление требует отдельного решения и не входит в миграцию.

## 6. Quality gates

| Gate | Обязательное доказательство |
| --- | --- |
| На каждый PR | strict TypeScript без suppressions «для миграции», lint/boundaries, unit/property, content validation, app build, затронутые UI/E2E |
| Core contract | deterministic commands; property sequences; serialization/migration fixtures; Node run с запретом DOM/platform globals |
| Content | schema/refs/locales/assets/checksum + human factual/editorial/rights approval; shipped bundle audit не включает private metadata |
| Web vertical slice | Playwright move/miss/cancel/resize/check/replay/storage/a11y; 360/390/430 px, short height, max supported font, pseudolocale |
| Renderer/web | 18 overlapping worst-case cards в production browser harness: scripted/manual Pointer Events trace, geometry/resize, input-to-frame/long-task/frame/memory baseline |
| Renderer/Android | Тот же 18-card stress на exact Capacitor artifact и lower-bound Android; budgets и physical evidence обязательны в `AND-02` |
| Accessibility | keyboard + automated scan + TalkBack manual completion; no color/audio/motion-only feedback; focus/announcements evidence |
| Android artifact | physical low/mid/current devices; offline first run, system Back, safe areas, background/kill/restore, low storage, corrupt storage, update migration |
| Release | exact signed/store artifact, clean/update install, network/permission audit, content approvals, rollback rehearsal, no P0/P1 |

Property tests должны генерировать последовательности moves/checks/restarts/resizes и минимум: 1–18 cards, 2–5 containers, repeated same-container moves, invalid IDs, 10 000 z raises, serialization between commands. UI tests не заменяют property tests, а emulator/Playwright не заменяют физический Android.

## 7. Риски и точки решений

### Блокируют соответствующую раннюю задачу

- `[Решено в DEC-01]` **Foundation contracts:** pnpm workspace на Node 24 LTS; vanilla TypeScript UI; immutable reducer; Zod/Vitest/fast-check/Playwright; детали и version lines — [ADR 0002](../decisions/0002-foundation-toolchain-and-runtime.md).
- `[Решено в DEC-01]` **Coordinate contract:** integer basis points `0..10_000` относительно card travel rectangle; resize не мутирует state, transfer clamp-ит в destination, miss сохраняет placement. Детали — [ADR 0003](../decisions/0003-logical-coordinate-contract.md).
- `[Решено 2026-07-20]` **Browser renderer gate:** `UI-01` закрывается по воспроизводимому production-browser baseline; product owner Кирилл утвердил перенос physical artifact gate без ослабления требований в `AND-02`.
- `[Требует решения]` **Android renderer gate:** нижняя граница Android device matrix и численные budgets input/frame/long-task/memory. До закрытия `AND-02`, но не до web vertical slice.
- `[Решено в CNT-01]` **Localization storage:** единый key catalog + locale overlays; production fallback запрещён, каждый объявленный locale обязан содержать полный набор используемых ключей. Единица review — уровень с выбранным locale overlay.
- `[Частично решено в UI-02]` **Font scale:** production-browser renderer обязан сохранять полные bounds и достижимость при 200%; platform maximum и accessible move pattern утверждаются до `A11Y-01/AND-02`. Pointer mechanics можно разрабатывать раньше.
- `[Требует решения]` **Android identity/policy:** application ID, min/target OS, portrait lock, form factors и signing custody. До `AND-01`, не блокирует web vertical slice.

### Можно отложить без риска для foundation

- Result labels, Perfect reward, hints, explanation-before-solve, undo и отдельный Start screen — держать policy/presentation seams; нужны до соответствующего UX/release scope, не до pure core movement.
- Сохранение unfinished session — progress и settings versioning реализовать отдельно; session codec включить после product policy.
- Финальные palette/art templates, музыка и полный haptic set — tokens/ports допускают approved minimum/no-op.
- Точное число уровней в 6–8 launch packs, все 10 переводов и массовый asset pipeline — после Android vertical slice.
- Analytics/crash provider — no-op composition сохраняет privacy-first foundation.
- Remote catalog, CMS, cloud sync и optional account — отдельный post-release architecture stage.
- Subscription/billing/entitlements — только `MON-01`, после доказанного каталога/cadence.
- iOS policies и Windows distribution/update channel — перед их milestones; Android не ждёт их.

### Наблюдаемые технические риски

| Риск | Раннее доказательство | Fallback/decision point |
| --- | --- | --- |
| DOM renderer не держит 18 cards | `UI-01` browser baseline, затем `AND-02` на lower-bound Android artifact | оптимизация, затем renderer ADR; Canvas не default |
| Resize портит композицию | geometry property tests + rotate/resize loops | уточнить anchor/normalization до persistence fixtures |
| Drag конфликтует со scroll | threshold/axis/edge-scroll physical tests | менять input policy по измерениям/playtest, не глобальный `touch-action:none` |
| z-order растёт бесконечно | compaction property test 10 000 raises | deterministic renumber preserving relative order |
| Storage/update теряет progress | old/corrupt/future/interrupted fixtures | quarantine + safe in-memory/default fallback; не overwrite future data |
| 10 locale ломают смысл/layout | key coverage, pseudolocale, native review | locale-specific release block, не silent fallback |
| Assets раздувают bundle/нарушают права | manifest, checksum, dimensions/format/licence budgets | reject build/content before Vite packaging |
| Capacitor lifecycle расходится с web | explicit LifecyclePort + exact artifact tests | platform adapter fix; core contract остаётся общим |
| Signing/SDK policy задерживает release | owners/IDs/keys подготовить параллельно web slice | блокирует только native/release gate, не foundation |

## 8. Итоговый порядок выполнения

### Critical path

```text
DEC-01
  → FND-01
  → CNT-01 ─┬→ CNT-02 ───────────────┐
            └→ CORE-01 → CORE-02 ────┤
  → APP-01 → UI-01 → UI-02 → INP-01 → INP-02
                         ├→ FLOW-01 ──┤
  CORE-03 → PLAT-01 ─────┤            ├→ E2E-01 → Web slice gate
                         ├→ NAV-01 ───┤                 ↓
                         └→ A11Y-01 ──┘              AND-01
                                                       ↓
                                                    AND-02
                                                       ↓
                                                    CNT-03
                                                       ↓
                                                    REL-01
                                                       ↓
                                                    IOS-01 → WIN-01

MON-01 — отдельная post-release ветка, не часть пути первого релиза.
```

`FND-02` развивается рядом со всем путём. `TOK-01` параллелен core/content; `AV-01` подключается после ports/flow и не блокирует core mechanics. Подзадачи разных паков можно вести параллельно только после freeze общего contract; изменения общего `LevelDefinition`, command/event API и coordinate model сериализуются через review.

### Milestone gates

| Milestone | Вход | Выход/условие перехода |
| --- | --- | --- |
| G0 Foundation ready | `DEC-01`, owners технических решений | clean workspace/build/CI; strict boundaries; app и packages импортируются по правилам |
| G1 Core/content ready | `CNT-01/02`, `CORE-01/02/03` | один valid level; pure deterministic Node core; corrupt/future/migration fixtures зелёные |
| G2 Renderer/input ready | `UI-01/02`, `INP-01/02`, `TOK-01` | production-browser 18-card baseline зафиксирован; resize/overlap/scroll/cancel regression закрыта |
| G3 Web vertical slice | `FLOW-01`, `PLAT-01`, `NAV-01`, `A11Y-01`, `E2E-01` | один complete offline level; browser quality gate и a11y acceptance зелёные |
| G4 Android vertical slice | `AND-01/02`, optional minimum `AV-01` | exact artifact проходит physical renderer budgets/device matrix, lifecycle/update/storage и 5-person playtest |
| G5 Android beta | `CNT-03` и release services | весь approved launch content/10 locale, privacy/store/support/signing готовы |
| G6 Android release | `REL-01` | staged rollout gate выполнен; есть evidence и rollback/monitoring ownership |
| G7 iOS | стабильный Android + gap audit | iOS artifact/device/store gates выполнены |
| G8 Windows | завершённый iOS milestone + gap audit | Tauri artifact/distribution/update gates выполнены |

Новый scope не проталкивается через milestone «заодно»: backend/account/remote catalog/subscription требуют отдельного решения, ADR и плана после G6.

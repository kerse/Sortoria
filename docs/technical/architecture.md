# Целевая архитектура

## Решение

Production-приложение — TypeScript/Vite web app. Android и позднее iOS упаковываются Capacitor, Windows — Tauri. Общие правила игры не зависят от DOM, framework, storage и platform SDK. Платформенный путь зафиксирован в [ADR 0001](../decisions/0001-capacitor-first.md), foundation toolchain и runtime contracts — в [ADR 0002](../decisions/0002-foundation-toolchain-and-runtime.md), координаты — в [ADR 0003](../decisions/0003-logical-coordinate-contract.md).

Прототип служит поведенческим reference: свободные координаты, overlap/z-order, Pointer Events, cancel/recovery, check loop и progress. Production-код из него не копируется модулем целиком.

## Границы пакетов

```text
apps/sortoria
  ├─ app/navigation + composition
  ├─ features/table, progress, settings
  ├─ rendering/input/audio
  └─ platform ports → web | Capacitor | Tauri adapters

apps/sortoria ──→ game-core ───────→ game-contracts
      ├─────────→ game-content ────→ game-contracts
      └─────────→ design-tokens
```

Общие serializable types вынесены в leaf `packages/game-contracts`: `game-core` и `game-content` зависят от contracts, но не друг от друга. Валидированный `LevelDefinition` передаётся в core через application composition.

- `game-core`: state transitions, placement coordinates/z-order, validation результата, deterministic randomization, progress/session serialization contracts. Никаких DOM/Capacitor/Tauri imports.
- `game-contracts`: leaf-пакет shared IDs, version primitives, `LevelDefinition` и serializable placement; без runtime dependencies и platform globals.
- `game-content`: schema/types, JSON packs, editorial metadata и build-time validation. Не хранит runtime state.
- `design-tokens`: platform-neutral named tokens; не содержит finished content art.
- `apps/sortoria`: screens, DOM renderer, Pointer Events, accessibility, adapters storage/audio/haptics/lifecycle, build composition.

Dependency rule: app может зависеть от packages; core и content могут зависеть только от public exports leaf-пакета `game-contracts`, но не друг от друга; packages не зависят от app.

## Core API contract

Команды должны быть явными и тестируемыми: `createSession`, `dispatch` с discriminated commands (`card_moved`, `check_requested`, `restart_requested`) и `restoreSession`. Выход — новое immutable serializable state плюс domain events; UI не вычисляет правильность и не редактирует progress самостоятельно.

State хранит logical/container-local coordinates, а не screen pixels. Преобразование размеров, hit testing и pointer offsets принадлежат table feature. Active pointer/DOM element не сериализуются.

Core использует immutable reducer: входы не мутируются, результат команды содержит новое state и domain events. Публичные signatures и shared types не используют DOM; proof находится в [`examples/core-contracts.ts`](examples/core-contracts.ts).

Serializable placement хранит целые logical basis points `0..10_000` относительно travel rectangle контейнера. Resize меняет только projection, transfer вычисляет и clamp-ит координату в destination, а miss сохраняет исходный placement. Полный rounding contract задан в [ADR 0003](../decisions/0003-logical-coordinate-contract.md).

## Rendering и input

- Начать с HTML elements + CSS transforms; low-card-count прототип подтверждает жизнеспособность подхода.
- Pointer Events для mouse/touch/stylus; native HTML drag-and-drop не используется.
- Один visual drag layer, исходная карта скрыта/placeholder, единая drop policy.
- Container resize пересчитывает визуальную позицию из нормализованной/logical, не меняя смысла размещения.
- Переход на Canvas/PixiJS допускается только после профилирования на нижней границе device matrix и отдельного ADR.

До реализации tabletop нужен production-browser spike: 16–18 cards, максимальные visuals, overlap, auto-scroll, font scaling и responsive geometry. Он фиксирует baseline и разрешает DOM implementation, но не является Android evidence. Проверка exact Capacitor artifact на low-tier Android, утверждённые performance budgets и устройство нижней границы обязательны в `AND-02`.

## Ports и adapters

Минимальные порты:

- `ProgressStore`: load/save/reset с version/migration result;
- `Lifecycle`: foreground/background/back/orientation;
- `AudioOutput` и `Haptics` с no-op implementation;
- `Telemetry`: по умолчанию no-op, включается только утверждённой composition;
- `Entitlements`: только если утверждена monetization.

Ошибки adapter не должны ломать основной offline loop; core получает описанный результат, а UI показывает actionable fallback.

Первый релиз читает контент из локального versioned bundle и получает новые паки через обновление приложения. Будущий remote catalog должен реализовать отдельный `ContentRepository` adapter, проверку manifest/signature, кэш и безопасный fallback на локальную библиотеку; этот backend не входит в foundation scope.

Первый релиз не имеет собственного account backend. Будущий опциональный аккаунт и cloud sync вводятся через отдельные порты/адаптеры и ADR, не добавляя сетевую зависимость в `game-core` или бесплатный offline loop.

## Persistence и обновления

Хранятся раздельно: завершённый прогресс, настройки и при утверждении — незавершённая сессия. Каждый документ имеет `schemaVersion`; миграции последовательны, идемпотентны и тестируются на fixtures. Неизвестная future version не перезаписывается молча. Content version позволяет обнаружить удалённый/изменённый уровень. `[CORE-03]` До отдельного product/UX решения codec незавершённой сессии намеренно не реализуется; доступны только progress/settings codecs.

`[Требует решения]` Product + tech: сохранять ли незавершённую раскладку и что делать при несовместимом content update.

## Build и supply chain

- Foundation использует Node.js 24 LTS, pnpm 11, TypeScript 7, Vite 8, Vitest 4, Playwright 1 и Zod 4; точные версии фиксируются root manifests/lockfile в `FND-01`. Capacitor/Tauri фиксируются только в соответствующих platform milestones.
- Foundation CI выполняется в GitHub Actions на clean checkout: frozen install, runtime/format/lint/boundary/type/unit/content/build gates и Playwright smoke. Browser failure artifacts хранятся 7 дней; signing/deploy credentials в foundation workflow отсутствуют.
- Один lockfile и reproducible CI install; секреты signing не попадают в Git или web bundle.
- Content/assets валидируются до Vite build.
- Web bundle один по исходникам, но platform composition может включать разные adapters/config; запрещено runtime угадывать платформу в core.

## Quality gates

- strict TypeScript и согласованная lint/format policy;
- unit/property tests core, schema/content tests, Playwright UI и physical-device acceptance;
- публичные package boundaries проверяются lint/build;
- performance, bundle и asset budgets блокируют release после утверждения чисел;
- platform permissions и сетевой трафик сверяются с privacy inventory.

## Решения до production

Tech lead утвердил vanilla TypeScript UI, immutable core, version matrix, pnpm workspace и coordinate contract в ADR 0002/0003, а GitHub Actions — как foundation CI provider в `FND-02`. До следующих milestones остаются persistence policy, performance/bundle budgets и platform device/OS policies. Изменение Capacitor-first пути оформляется новым ADR.

# ADR 0002: Foundation toolchain и runtime contracts

- **Статус:** принято
- **Дата:** 2026-07-20
- **Владелец:** tech lead

## Контекст

До создания production workspace необходимо однозначно выбрать инструменты, UI-подход и модель обновления core. Иначе `FND-01`, `CNT-01` и `CORE-01` могут закрепить несовместимые публичные контракты. Решение не меняет Capacitor-first путь из [ADR 0001](0001-capacitor-first.md).

## Решение

### Workspace и версии

- Один monorepo на `pnpm` workspaces, один корневой lockfile и только ESM-пакеты.
- Runtime для локальной разработки и CI — Node.js `24.x` LTS. `.node-version`, `engines` и CI фиксируют эту major line; CI использует конкретный patch.
- `packageManager` фиксирует точную версию `pnpm 11.x`. Установка в CI выполняется с frozen lockfile.
- Foundation line: TypeScript `7.x`, Vite `8.x`, Vitest `4.x`, Playwright `1.x`, Zod `4.x`. `FND-01` фиксирует точные версии без `latest` и без плавающих диапазонов в lockfile.
- Capacitor и Tauri не входят в foundation install: их версии фиксируются в `AND-01` и `WIN-01` соответственно после проверки актуальных platform requirements.

Node 24 выбран как текущая LTS-линия, а не Node 26 Current. Vite 8 поддерживает Node 24. Переход на новую major line выполняется отдельным toolchain PR с полным quality gate.

### UI

Первый web vertical slice использует vanilla TypeScript, DOM elements и CSS transforms без UI framework. Рендер строится из небольших компонентов с явными `mount/update/dispose`; shipped content вставляется через DOM properties (`textContent`, attributes), а не через неэкранированные HTML-строки. Весь экран не заменяется через `innerHTML` при каждом domain update.

Framework можно добавить только отдельным ADR, если app-shell complexity или измерения сопровождения покажут необходимость. Canvas не является default и требует renderer spike и отдельного ADR по правилам ADR 0001.

### Core update model

`game-core` предоставляет чистые функции и immutable reducer:

```ts
createSession(level, seed) -> GameState
dispatch(state, level, command) -> { state, events }
restoreSession(document, level) -> RestoreResult
```

- Входной `state`, `level` и `command` никогда не мутируются.
- Успешная команда возвращает новое serializable state; неизменившиеся readonly-подструктуры могут переиспользоваться.
- Ошибки команд и восстановления являются discriminated results, а не UI exceptions.
- Время, random и platform effects не читаются глобально: seed и необходимые metadata передаются явно.
- Domain events описывают уже совершившийся факт; они не содержат DOM, viewport coordinates или callbacks.

Публичные shared-типы (`LevelDefinition`, IDs, placement и version primitives) живут в leaf-пакете `game-contracts`. `game-core` и `game-content` зависят от `game-contracts`, но не друг от друга. Приложение зависит от всех трёх. Это исключает цикл между schema и reducer.

### Runtime validation и тесты

- Zod 4 валидирует неизвестные данные на границе content/storage; внутри core используются уже типизированные значения.
- Vitest 4 запускает unit и integration tests в Node environment.
- `fast-check` используется для property sequences core/geometry.
- Playwright запускает только black-box browser E2E; UI-тесты не импортируют private state страницы.
- Проверка `game-core` и `game-contracts` компилируется с `lib` без DOM. DOM-типы разрешены только приложению и browser adapters.

## Границы зависимостей

```text
game-contracts <── game-core
       ▲
       └────────── game-content

game-contracts ─┐
game-core ──────┼──> apps/sortoria <── design-tokens
game-content ───┘
```

Запрещены зависимости packages на app, core на content, content на core, design-tokens на app/content и любые platform/DOM imports в contracts/core. Cross-package imports идут только через public exports.

## Последствия

- Core signatures можно компилировать и тестировать в Node без UI и DOM.
- Vanilla UI оставляет drag lifecycle явным, но требует обязательного `dispose` и component-level tests.
- Leaf contracts package добавляет один пакет, зато schema и reducer не образуют цикл.
- Major upgrades инструментов становятся намеренными и проверяемыми изменениями.

## Рассмотренные альтернативы

- npm workspaces: достаточно функциональны, но pnpm даёт строгую адресацию workspace dependencies и единый быстрый install для нескольких пакетов.
- React/Lit с foundation: полезны для более сложного UI, но текущий vertical slice не доказал необходимость framework runtime.
- Контролируемая мутация core: может уменьшить allocations, но усложняет property tests, replay и обнаружение случайных изменений входного state.
- Schema types в `game-content` с импортом из core: создаёт запрещённую зависимость core → content или дублирование типов.

## Условия пересмотра

- Измеренная проблема производительности immutable reducer на целевом maximum (18 cards).
- UI lifecycle становится источником повторяющихся дефектов, которые framework решает с приемлемым bundle/runtime cost.
- Выбранная major line достигает EOL или блокирует обязательный security/platform update.


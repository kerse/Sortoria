# ADR 0003: Logical coordinate, resize и transfer contract

- **Статус:** принято
- **Дата:** 2026-07-20
- **Владелец:** tech lead

## Контекст

Прототип после первого layout превращает относительные координаты в CSS pixels. Из-за этого resize меняет композицию непредсказуемо, а сохранённая сессия зависит от viewport. Production state должен быть детерминированным, serializable и независимым от DOM.

## Решение

### Serializable placement

```ts
type LogicalCoordinate = number; // integer 0..10_000

type Placement = Readonly<{
  containerId: ContainerId;
  x: LogicalCoordinate;
  y: LogicalCoordinate;
  z: number; // non-negative safe integer, normalized by core
}>;
```

`x` и `y` — целые basis points в диапазоне `0..10_000`. Они задают положение левого верхнего угла карты внутри **travel rectangle** контейнера: content box контейнера минус текущие визуальные width/height карты. `0` совпадает с начальной границей, `10_000` — с конечной. CSS pixels, viewport size, pointer offset и DOM rect не входят в state. Runtime codec отклоняет нецелые и выходящие за диапазон координаты; `z` обязан быть non-negative safe integer.

### Projection и rounding

Для оси с `travel = max(0, surfaceSize - cardSize)`:

```text
viewportOffset = travel * logical / 10_000
logical = round(clamp(viewportOffset, 0, travel) / travel * 10_000)
```

При `travel = 0` renderer использует offset `0`, а inverse projection возвращает `0`. Деление выполняется в double precision. Единственная канонизация domain state — JavaScript `Math.round` после clamp в `0..10_000` (для неотрицательных half-ties — к большему целому); subpixel CSS projection не записывается обратно в state. Поэтому повторный render/resize без команды не меняет state.

Surface и card metrics измеряются в одной CSS-pixel coordinate space после border/safe-area deductions. Renderer может использовать subpixel transforms; визуальное округление не влияет на сериализацию.

### Resize

Resize, font scale и orientation пересчитывают только projection из неизменного `Placement`. Container и logical coordinates не меняются. Если временно `cardSize > surfaceSize`, карта прижимается к offset `0`, событие отмечается geometry diagnostic, а state сохраняется для восстановления композиции после возврата допустимого размера. Quality gate не допускает такой layout на поддерживаемой матрице.

### Drag и container transfer

- Pointer controller хранит transient grab offset вне domain state.
- Во время preview позиция может быть в viewport pixels и не сериализуется.
- При drop в тот же или другой контейнер controller вычисляет желаемый top-left относительно content box destination, вычитая grab offset, clamp-ит его к destination travel rectangle и один раз преобразует в basis points.
- Успешный transfer атомарно меняет `containerId`, `x`, `y` и поднимает карту наверх в destination z-order.
- Drop вне однозначной цели не dispatch-ит domain command и сохраняет исходный `Placement` byte-for-byte.
- Keyboard/screen-reader move использует тот же domain command и явную destination placement policy; отдельного набора правил корректности нет.

### Initial placement и z-order

Deterministic scatter получает только `LevelDefinition`, seed и logical layout profile и сразу создаёт basis-point coordinates. Core поддерживает конечный non-negative safe-integer z-order и детерминированную stable normalization; точный алгоритм и threshold фиксируются тестами `CORE-01/INP-02` и не меняют относительный порядок.

## Последствия

- Сессия воспроизводится на другом viewport без сохранения screen pixels.
- Изменение размера карты из-за locale/font scale сохраняет относительный смысл позиции в доступной области.
- Transfer зависит от фактической геометрии только в момент команды; core получает уже нормализованный destination.
- Геометрические property tests могут проверять bounds, round-trip, resize loops и transfer независимо от DOM.

## Рассмотренные альтернативы

- Float `0..1`: проще на входе, но создаёт неканоничные serialized values и шум round-trip.
- Координата центра карты: усложняет точное удержание карты в bounds при разных размерах.
- CSS pixels: ломают cross-device restore и resize semantics.
- Автоматически переписывать state на resize: превращает presentation event в domain mutation и накапливает rounding drift.

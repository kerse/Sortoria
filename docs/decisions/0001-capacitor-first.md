# ADR 0001: Capacitor-first путь production-разработки

- **Статус:** принято
- **Дата:** 2026-07-20
- **Владельцы:** `[Требует решения]` назначить tech owner ADR

## Контекст

Рабочий прототип — HTML/CSS/JavaScript стол с небольшим числом объектов, custom pointer interaction и требованием Android first, затем iOS и Windows. Продукту важны offline gameplay, быстрые итерации контента и одна общая логика.

## Решение

Использовать TypeScript и Vite. Android/iOS упаковывать Capacitor, Windows — Tauri. Правила, content contract и serializable state держать независимыми от web/Capacitor/Tauri layers. Начать DOM/CSS renderer; менять renderer только по данным профилирования.

## Последствия

- Можно переносить поведение прототипа по features, не копируя его архитектуру.
- Native SDK доступны через adapters, но основной игровой surface остаётся web-rendered.
- Android — первый release path; iOS/Windows требуют platform QA, а не считаются «бесплатными» сборками.
- Команда обязана тестировать browser layer и реальные packaged artifacts.
- Ads/analytics/purchases/accounts не добавляются до product/privacy решения.

## Рассмотренные альтернативы

- Продолжить vanilla prototype: быстро краткосрочно, но не даёт нужных package/contracts и native release discipline.
- Полный native UI: максимальная platform integration, но дублирует tabletop и замедляет Android/iOS/Windows parity.
- Игровой engine/Canvas с начала: добавляет pipeline и accessibility cost без доказанной performance-проблемы.

## Условия пересмотра

- DOM renderer не выполняет утверждённый performance budget на нижней границе device matrix после профилирования и разумной оптимизации.
- Обязательная platform feature невозможна/ненадёжна через выбранный wrapper.
- Store policy или security constraint делает путь неприемлемым.

Пересмотр требует spike с измерениями и нового ADR. Открытые параметры (версии Capacitor/Tauri, OS minimum, renderer budget) решаются в [архитектуре](../technical/architecture.md) и [delivery plan](../technical/mobile-delivery.md), не меняя статус этого ADR автоматически.

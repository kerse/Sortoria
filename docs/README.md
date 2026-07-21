# Документация Sortoria

Эта папка — источник актуальных требований к production-версии. Рабочий веб-прототип находится в [`prototypes/web-v1`](../prototypes/web-v1/README.md), а его архивные планы — в [`archive/web-prototype`](archive/web-prototype/). Архив описывает историю прототипа и не задаёт требования автоматически.

## Статус документов

| Область | Документ | Статус | Кто утверждает |
| --- | --- | --- | --- |
| Ценность, аудитория, границы | [`product/product-brief.md`](product/product-brief.md) | Аудитория 12+, 10 языков и глобальный Android-релиз утверждены; нужны цели | Владелец продукта |
| Контент и редакционный процесс | [`product/content-strategy.md`](product/content-strategy.md) | Процесс описан; нужен объём запуска | Продукт + редактор |
| Монетизация | [`product/monetization.md`](product/monetization.md) | На старте всё бесплатно; подписка позже утверждена как направление | Владелец продукта |
| Аналитика и приватность | [`product/analytics-and-privacy.md`](product/analytics-and-privacy.md) | Privacy-first основа готова; провайдер не выбран | Продукт + владелец privacy |
| Этапы выпуска | [`product/roadmap.md`](product/roadmap.md) | Ворота готовы; нужны объём, команда и сроки | Продукт + tech lead |
| Правила и прогрессия | [`design/game-design-document.md`](design/game-design-document.md) | Ядро готово; подсказки и награды не утверждены | Владелец продукта + game designer |
| Пользовательские сценарии | [`design/ux-flow.md`](design/ux-flow.md) | Основной flow готов; нужны onboarding и accessibility | Продукт + UX |
| Визуальное направление | [`design/art-direction.md`](design/art-direction.md) | Ограничения готовы; нужны moodboard и финальные токены | Art/UX lead |
| Звук и тактильная отдача | [`design/audio-direction.md`](design/audio-direction.md) | Система сигналов готова; нужен объём и исполнитель | Продукт + audio/UX |
| Архитектура | [`technical/architecture.md`](technical/architecture.md) | Foundation contracts, browser baseline и production renderer приняты; нужны input и platform policies | Tech lead |
| Переход к production-стеку | [`technical/production-migration-plan.md`](technical/production-migration-plan.md) | задачи web vertical slice через `E2E-01` выполнены; следующий шаг — `AND-01` | Tech lead + QA lead |
| Модель контента | [`technical/content-model.md`](technical/content-model.md) | Контракт готов на уровне требований; нужен формат источников | Tech lead + редактор |
| Доставка на платформы | [`technical/mobile-delivery.md`](technical/mobile-delivery.md) | Pipeline описан; нужны OS/device policies | Tech lead + release owner |
| Стратегия тестирования | [`quality/test-strategy.md`](quality/test-strategy.md) | Уровни и ворота готовы; нужны устройства и SLO | QA lead + продукт |
| Готовность релиза | [`operations/release-readiness.md`](operations/release-readiness.md) | Checklist готов; владельцы не назначены | Release owner |
| План публикации в stores | [`operations/store-release-plan.md`](operations/store-release-plan.md) | Этапы готовы; нужны аккаунты, география и rollout | Продукт + release owner |
| Выбор платформенного пути | [`decisions/0001-capacitor-first.md`](decisions/0001-capacitor-first.md) | Принято | Tech lead |
| Foundation toolchain и runtime contracts | [`decisions/0002-foundation-toolchain-and-runtime.md`](decisions/0002-foundation-toolchain-and-runtime.md) | Принято | Tech lead |
| Logical coordinates | [`decisions/0003-logical-coordinate-contract.md`](decisions/0003-logical-coordinate-contract.md) | Принято | Tech lead |

Статус «готово» означает, что документ пригоден как рабочая рамка. Он не означает, что отмеченные решения уже приняты.

## Что уже зафиксировано

- Production-код: TypeScript + Vite; Android/iOS через Capacitor, Windows через Tauri.
- `game-core` не зависит от DOM, браузерного хранилища и платформенных SDK.
- Главная механика — свободное размещение и перекрытие карточек на столе, а не fixed-slot quiz.
- Все launch-паки используют эту механику; разнообразие создаётся темами, визуалами, сложностью и настроением.
- Первый релиз — офлайн single-player на Android; аккаунты, UGC и серверное gameplay вне первого релиза.
- Прототип — исследовательский эталон поведения, но не кодовая база для продолжения разработки.
- Первый релиз: 6–8 бесплатных пачек без paywall. Долгосрочно — подписка на расширенный каталог; реклама не входит в направление.
- Sortoria развивается как библиотека: сначала паки поставляются с app updates, после подтверждения спроса может появиться удалённый каталог.
- Контент создаётся AI-assisted, но публикуется только после человеческой factual/editorial/rights проверки.
- Порядок платформ: Android → iOS → Windows.
- Первый релиз работает без аккаунта; позже возможен опциональный аккаунт для cloud save и межплатформенного доступа.
- Стартовая библиотека широко показывает продукт: история, наука, география, природа, культура и `Залипалки`; бренды/licensed pop culture не входят в launch scope.

## Порядок решений до production-разработки

1. **Владелец продукта:** утвердить параметры подписки, content cadence и измеримые цели из [product brief](product/product-brief.md) и [монетизации](product/monetization.md). Позиционирование широкой аудитории 12+, 10 launch-языков, глобальный Android-релиз и модель «подписка + бесплатные пачки» уже приняты.
2. **Владелец продукта + game designer/UX:** утвердить fail/error loop, onboarding, hints, progression, rewards и accessibility alternative в [GDD](design/game-design-document.md) и [UX flow](design/ux-flow.md).
3. **Владелец продукта + редактор:** утвердить число паков/уровней, темы, источники, спорные темы, локализацию и SLA исправлений в [content strategy](product/content-strategy.md).
4. **Art/UX/audio:** утвердить moodboard, palette, typography, card templates, motion, sound и haptics в [art direction](design/art-direction.md) и [audio direction](design/audio-direction.md).
5. **Privacy owner + продукт:** утвердить события, провайдеров, consent/retention и тексты disclosure в [analytics and privacy](product/analytics-and-privacy.md).
6. **Tech lead + QA/release owner:** зафиксировать версии инструментов, storage contract, device/OS matrix, signing ownership и release gates.
7. После пунктов 1–6 оценить объём и даты roadmap. Реализацию можно начинать только с утверждённого vertical-slice scope; массовое производство контента — после принятия content workflow.

## Правило изменения требований

Решение снимает пометку `[Требует решения]` только вместе с именем владельца и датой. Архитектурные изменения оформляются ADR в `docs/decisions/`. Если поведение прототипа расходится с утверждённым документом, приоритет у актуальной документации.

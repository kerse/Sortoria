# Художественное направление

## Характер

Тёплый, тактильный, любознательный настольный мир. Карточки ощущаются физическими объектами, но информация читается быстрее, чем декоративные детали. Тон — спокойный и ободряющий, не школьный и не «панель управления».

В маркетинге и первом впечатлении сначала показывается удовольствие от движения и раскладывания карточек, затем — разнообразие тем и возможность узнавать новое.

Утверждённое направление — стилизованный уютный стол с убедительной физичностью: узнаваемые бумага, дерево, ткань, мягкие тени и естественное наложение карточек. Полный фотореализм не обязателен; если production budget и производительность позволяют, реалистичные материалы усиливают стилизованную основу, а не заменяют её.

## Визуальные принципы

- Стол создаёт глубину мягкой текстурой, зонами и тенями без визуального шума.
- Карта отделяется от поверхности контуром/тенью; rotation умеренный.
- Категории выглядят как области размещения, а не как fixed slots.
- Иерархия строится типографикой и формой; цвет не единственный носитель статуса.
- На ширине 360 px label и status остаются читаемыми при поддерживаемом font scale.
- Темы контента объединяет единая система рамок, масок, подписей и обработки иллюстраций.

## Система карточек

Нужны шаблоны: text, flag, portrait, circle и cutout. Для каждого задаются aspect ratio, safe area, min/max текста, crop/focal point, fallback без изображения, loading/error state и accessibility alt.

Исходники и производные assets разделяются. Экспорт фиксирует размеры, colour space, формат, compression budget, atlas/mask rules, naming и licence metadata.

## Состояния и motion

Обязательные состояния: idle, pressed, dragging/lifted, drop target, correct, error, focus, disabled/locked. Motion sheet задаёт lift, follow, drop/return, check, error, success и screen transition.

Reduced motion оставляет мгновенную смену состояния и короткое fade, убирает tilt, bounce, parallax и масштабирование. Анимация не задерживает input и не является единственным подтверждением.

## Токены и контраст

Palette, typography, spacing, radii, shadows, z-layers и durations сначала утверждаются как именованные токены, затем реализуются в `packages/design-tokens`. Контраст проверяется на реальных состояниях, включая текст на иллюстрации и dimmed/locked UI.

Для production vertical slice утверждён технический минимум `TOK-01`: системный font stack без отдельной лицензии, тёплая semantic palette, WCAG AA `4.5:1` для фактически используемого обычного текста и `3:1` для focus/drop indicators, а также reduced-motion policy `0ms` для spatial transform и короткий `80ms` fade. Это не финализирует launch palette, moodboard или card art.

## Права и этика

- У каждого production asset есть автор/источник, лицензия, ограничения, дата получения и proof file/link.
- Moodboard — направление, а не разрешение копировать.
- Портреты исторических фигур и культурные символы проверяются на корректность и стереотипы.
- AI-generated assets, если допустимы, маркируются и проходят отдельную проверку прав/consistency.

## Пакет до production

- утверждённый moodboard и «не делаем»;
- финальные palette/type licenses и token sheet;
- компоненты стола, зон, карточек, feedback, results и settings;
- motion prototype и reduced-motion variant;
- asset specification и rights register;
- icon/store-art direction, согласованное с [планом store-релиза](../operations/store-release-plan.md).

## Решения до production

`[Требует решения]` Art/UX lead: moodboard, конкретный баланс стилизации и реалистичных материалов, финальный набор card templates.

`[Требует решения]` Владелец продукта: допустимы ли stock/AI-generated assets и какой уровень уникальности нужен на launch.

`[Требует решения]` Art lead + tech lead: budgets форматов/размеров после device/performance spike.

`[Требует решения]` UX lead: поддерживаемый system font scale и целевой стандарт контраста.

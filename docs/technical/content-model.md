# Модель контента

## Разделение данных

1. **Shipped content** — локализованные поля и gameplay-данные, попадающие в приложение.
2. **Editorial metadata** — источники, лицензии, review status, авторы и заметки; по умолчанию не попадает в client bundle.
3. **Runtime state** — позиции, z-order, проверки и прогресс; никогда не является частью уровня.

## Сущности

```text
ContentManifest
  schemaVersion, contentVersion, defaultLocale, supportedLocales, packs[]

Pack
  id, order, titleKey, descriptionKey, levelIds[], accessRule, artRef?

Level
  id, packId, order, titleKey, subtitleKey, difficulty, mode,
  categories[], cards[], completionKey, authoredLayout?

Category
  id, titleKey, order, visualTheme?

Card
  id, titleKey, shortTitleKey?, correctCategoryId, explanationKey,
  visual?, accessibilityKey?

Visual
  kind, assetId, shape, focalPoint?, crop?, altKey?
```

IDs — стабильный `lower_snake_case`, не выводятся из переводимого текста и уникальны в определённой schema scope. Порядок всегда явный.

`mode` первого релиза поддерживает только один правильный `correctCategoryId`; новый режим с несколькими ответами требует нового discriminated schema и GDD, а не optional-полей без семантики.

## Локализация

Тексты хранятся по ключам или locale overlays, чтобы gameplay JSON не дублировался. Build проверяет наличие default locale и всех обязательных ключей. Fallback разрешён только в dev либо явно утверждён для релиза.

`[Решено в CNT-01]` Используется единый key catalog gameplay-данных и locale overlays `Record<key, string>`. Manifest явно перечисляет default/supported locales; validator требует полный набор используемых ключей в каждом объявленном locale. Единицей review остаётся уровень вместе с выбранным locale overlay.

## Editorial metadata

Для каждого factual claim:

```text
claimRef: entity/field
sources[]: title, publisher/author, urlOrCitation, accessedAt
review: author, factChecker, approver, status, approvedAt
notes: context, ambiguity, correction history
```

Для asset: автор/источник, licence identifier/text, proof URL/file, allowed use, attribution, expiry/restrictions. Private proof files не включаются в приложение.

## Validation gates

Build/CI отклоняет:

- неизвестные/дублирующиеся IDs, ссылки на отсутствующий pack/category/asset/key;
- пустую категорию, карточку без единственного ответа или explanation;
- неподдерживаемый mode/shape/locale/schemaVersion;
- отсутствие обязательного source/review/licence metadata;
- превышение утверждённых length/card/category/asset budgets;
- unsafe paths, несуществующие files, неверные dimensions/formats;
- несогласованные order и несовместимый authored layout.

Semantic fact-check остаётся человеческим gate: schema не доказывает истинность.

## Версионирование и совместимость

- `schemaVersion` меняется при изменении структуры/семантики.
- `contentVersion` меняется при любом shipped content update.
- Удаление/переименование ID требует alias/migration map, если ID встречается в progress.
- Content build выдаёт manifest/checksum для диагностики.
- Исправление ответа определяет, сохраняется ли старый completion; это policy, а не случайный side effect.

## Authored layout

По умолчанию initial position генерируется детерминированно в runtime и не входит в карточку. `authoredLayout` допустим только для уровня, где композиция является частью дизайна, и хранит нормализованные координаты с целевым layout profile.

## Решения до production

`[Требует решения]` Product/editorial: какие метаданные обязательны для простых и спорных claims.

`[Требует решения]` Tech/editorial: authoring source — hand-edited JSON, spreadsheet export или CMS; shipped JSON остаётся build artifact/contract. Также нужно зафиксировать разрешённые AI-инструменты и правила хранения их provenance.

`[Решено в CNT-01]` Runtime contract использует key catalog + locale overlays. В production validation silent fallback запрещён: каждый объявленный locale обязан содержать все используемые ключи; dev fallback оформляется только отдельной application policy.

`[Решено в CNT-01]` CLI дополнительно сверяет каждый asset с файловой системой: путь остаётся внутри bundle, файл существует, расширение и сигнатура соответствуют `mediaType`, фактические размеры совпадают с manifest. Технический лимит vertical slice — 512 KiB на один asset; launch-бюджеты могут быть пересмотрены в `CNT-03` с явным обновлением validator и fixtures.

`[Требует решения]` Product + tech: policy прогресса при исправлении правильного ответа или удалении уровня.

Редакционный процесс описан в [контентной стратегии](../product/content-strategy.md).

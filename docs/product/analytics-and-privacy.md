# Аналитика и приватность

## Базовая позиция

Первый build должен работать без аккаунта, сети и рекламного идентификатора. Пока measurement plan не утверждён, допустимы только локальные технические логи без отправки с устройства.

Будущий аккаунт допускается только как опциональная функция для cloud save и межплатформенного доступа. Его privacy/data lifecycle проектируется отдельным этапом; он не входит в первый релиз.

Добавление SDK требует: цели, перечня данных, правового основания, retention, стран обработки, opt-out/consent, store disclosure и владельца удаления/запросов.

## Минимальный инвентарь данных

| Данные | Цель | Хранение по умолчанию |
| --- | --- | --- |
| Прогресс, лучший результат, настройки | gameplay | локально на устройстве |
| Версия content/schema | миграция и диагностика | локально |
| Crash/ANR | стабильность | `[Требует решения]` не собирать или утверждённый provider |
| Product events | проверка продуктовой гипотезы | `[Требует решения]` |
| Purchase entitlement | доступ к покупке | только при выбранной монетизации |

Не собирать точную геолокацию, контакты, файлы, advertising ID или свободный текст без отдельной необходимости и review.

## Предлагаемый минимальный event set

Если аналитика утверждена:

- `app_open` — app version, platform, locale;
- `level_start` — pack/level/content version, replay flag;
- `first_card_moved` — input method, elapsed bucket;
- `level_check` — check number, placed/error counts;
- `level_complete` — result, duration bucket, checks, hints;
- `level_abandon` — last state и duration bucket;
- `accessibility_setting_changed` — setting name, без профилирования человека.

Не отправлять текст карточек, точные координаты drag или стабильный cross-app identifier. Debug telemetry не должна случайно превращаться в product analytics.

## Privacy workflow

1. Владелец события формулирует решение, которое будет принято по данным.
2. Privacy owner минимизирует payload и определяет consent/legal basis.
3. Tech lead проверяет offline/failure behavior и SDK permissions.
4. QA сверяет фактический сетевой трафик с privacy policy и store forms.
5. Для каждого релиза обновляется data inventory; неиспользуемые события удаляются.

## Дети и возраст

Sortoria позиционируется для широкой аудитории 12+ и не является специально детским продуктом. Поскольку часть аудитории остаётся несовершеннолетней, analytics/ads, store age groups и consent всё равно требуют отдельной правовой и store-policy проверки. Нельзя выводить возраст из поведения пользователя.

## Решения до production

`[Требует решения]` Владелец продукта: какие продуктовые вопросы действительно требуют telemetry и можно ли начать без неё.

`[Требует решения]` Privacy/legal owner: целевая аудитория, правовое основание, consent/opt-out, retention и процесс data-subject requests.

`[Требует решения]` Tech lead: crash/analytics provider либо подтверждение «без внешнего SDK».

`[Требует решения]` Release owner: privacy policy URL, контакт и ответственный за Google Play Data safety/App Store privacy labels.

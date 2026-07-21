# CNT-02 migration audit

## Scope

Only `edible_or_not` from `prototypes/web-v1/js/levels.js` is migrated. The other prototype levels and all prototype visual assets remain outside production content.

## Field-by-field review

| Prototype field | Production representation | Decision |
| --- | --- | --- |
| `id`, `packId`, `difficulty` | same values | preserved |
| `order: 1` | `order: 0` | normalized to the zero-based contiguous contract |
| `type: binary_sort` | `mode: single_category` | normalized to the frozen vertical-slice contract |
| title/subtitle/completion text | English locale keys | text preserved verbatim |
| category IDs/titles | category definitions + locale keys | values preserved; explicit order added |
| card ID/title/shortTitle/answer/explanation | card definitions + locale keys | values preserved verbatim |
| `image: null`, `shape: rectangle` | no `visual` field | equivalent contract default; no asset imported |

The executable snapshot in `scripts/content-source.test.ts` checks all fields above and asserts exactly one pack, one level, eight unique cards, a single answer reference per card, and zero assets.

## Editorial and rights review

- Each of the eight answer claims has a separately stored dictionary source and review record under `packages/game-content/editorial/`.
- No asset is shipped, so the asset-rights ledger is intentionally empty.
- **Human sign-off:** Кирилл, «повелитель приложения», explicitly approved the answers, facts, and exact English wording of all eight `edible_or_not` cards as fact-checker and editorial approver on 2026-07-20. The approval was recorded at `2026-07-20T20:49:36+02:00` and is asserted by the production-content test.
- Independent CNT-02 review still verifies schema, source adequacy, migration fidelity, and that this sign-off is represented consistently in every claim.

# Game content

Home for versioned JSON level packs, Zod schemas, pure validation API, deterministic canonicalization/checksum and editorial metadata contracts. Shipped and editorial documents are validated together but only `shipped` participates in the runtime checksum/bundle. Node filesystem CLI composition lives in root `scripts/`.

The package may import shared types only from `@sortoria/game-contracts`; it must not import the app, game-core, DOM or Node runtime APIs.

Do not place UI code, runtime progress or platform-specific assets here. See [`docs/technical/content-model.md`](../../docs/technical/content-model.md).

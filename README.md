# Sortoria

Sortoria is being prepared as a cross-platform card-sorting game: Android first, then iOS and Windows. The product direction is a tactile tabletop of freely movable cards, not a fixed-slot quiz.

## Repository map

- [`apps/sortoria`](apps/sortoria/README.md) — TypeScript/Vite production application workspace.
- [`packages/game-contracts`](packages/game-contracts/README.md) — DOM-free shared IDs and serializable contracts.
- [`packages/game-core`](packages/game-core/README.md) — platform-independent game rules and state.
- [`packages/game-content`](packages/game-content/README.md) — validated levels, cards and localization-ready content.
- [`packages/design-tokens`](packages/design-tokens/README.md) — shared visual tokens and asset contracts.
- [`prototypes/web-v1`](prototypes/web-v1/README.md) — preserved playable web prototype and its tests.
- [`docs`](docs/README.md) — active product, design, technical and release documentation.

## Prototype

The prototype remains runnable from its own folder:

```powershell
npm --prefix prototypes/web-v1 start
npm --prefix prototypes/web-v1 test
```

The root GitHub Pages entry redirects to the archived prototype while the new application is being built.

## Current implementation direction

The production application will use TypeScript and Vite, packaged with Capacitor for Android and iOS. Windows will reuse the same web game layer through Tauri. See [`docs/technical/architecture.md`](docs/technical/architecture.md).

## Production workspace

Use Node.js 24.18.0 and the pnpm version pinned in `package.json`:

```powershell
pnpm install --frozen-lockfile
pnpm check
```

# Sortoria application

This directory contains the minimal TypeScript/Vite workspace shell. Feature composition and the production application shell begin in `APP-01`; Capacitor and generated Android/iOS projects are added only at their platform milestones.

Do not copy the prototype source into this folder. Migrate by feature in this order:

1. Add `@sortoria/game-core` and render a single static level.
2. Rebuild the tabletop input as a production feature.
3. Add Capacitor only after the browser build passes its interaction tests.
4. Add Android, then validate the release build on hardware.

The future source layout is defined in [`docs/technical/architecture.md`](../../docs/technical/architecture.md).

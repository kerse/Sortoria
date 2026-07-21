# Scripts

Reusable repository scripts live here: content validation, asset checks, release preparation and CI helpers. Keep one-off migration commands out of this directory unless they are documented and repeatable.

- `check-runtime.mjs` enforces the Node.js patch pinned for CI.
- `check-boundaries.mjs` parses TypeScript/TSX imports and CSS `@import`, rejecting forbidden workspace, private, cross-package and Node runtime dependencies.
- `validate-content.mjs` runs the `CNT-01` API validator and prints deterministic checksum or exact issues. Until `CNT-02`, its default input is the golden schema fixture.
- `verify-foundation-gates.mjs` proves that deliberately invalid type, content and unit-test fixtures fail their gates.

The local equivalent of the foundation workflow is:

```powershell
pnpm exec playwright install chromium
pnpm ci:check
```

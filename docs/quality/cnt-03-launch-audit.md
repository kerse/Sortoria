# CNT-03 launch content audit

Status: **not passed**. This document records the executable launch target and its remaining human/product gates; it does not approve content on anyone's behalf.

## Working target

The conservative working target is six free packs with two levels each: history, science, geography, nature, culture and satisfying patterns. The ten locale target is `en`, `es`, `pt-BR`, `de`, `fr`, `ja`, `ko`, `ru`, `tr` and `id`.

`packages/game-content/editorial/launch-plan.json` is deliberately `proposed`. Product-owner approval of the exact pack/level volume and localization-owner approval of the locale set remain empty. Changing either field to approved requires a real named human, timestamp and the SHA-256 scope emitted for that exact target. Every approved pack likewise binds its editorial approval to its pack identity/order, level IDs and `contentVersion`; a later target or content revision invalidates the old signature record.

Run `pnpm content:launch:status` for a non-blocking machine-readable inventory. Run `pnpm content:launch:audit` for the release gate; it exits non-zero until the scoped decision approvals, exact ordered pack set, per-pack level target, scoped pack approvals and exact ordered ten-locale set are present. Duplicate or unplanned shipped entries are rejected.

The launch audit complements the existing schema, factual/editorial, source, rights and asset validators. A green launch inventory is not evidence that the claims, translations, rights, layouts or physical devices passed their separate gates.

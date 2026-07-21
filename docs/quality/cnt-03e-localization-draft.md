# CNT-03E1 localization draft contract evidence

Status: localization workspace prepared; translations and human approvals **not started**.

`packages/game-content/editorial/localization-plan.json` binds the exact launch locale set (`en`, `es`, `pt-BR`, `de`, `fr`, `ja`, `ko`, `ru`, `tr`, `id`) to the six planned authoring drafts. The English source is derived at audit time as an exact union of 280 unique keys and is protected by a deterministic SHA-256 content checksum. The nine target locales have no catalogs and retain pending status with null translator, reviewer, approver, and approval fields.

The localization draft audit rejects duplicate source keys, pack/locale drift, source count or checksum drift, incomplete or extra catalog keys, blank values, placeholder/tag mismatch, stale catalog source checksums, and claimed approvals. It also deterministically generates an in-memory `en-XA` pseudolocale, preserves message tokens, and validates its checksum. `en-XA` is not a launch locale and no machine translations or locale assets are stored.

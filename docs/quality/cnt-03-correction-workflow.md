# CNT-03 correction and progress policy

Status: implemented for the current catalog; the correction ledger is empty because no post-1.0.0 correction has been reported or approved.

Every shipped content change increments `contentVersion`. A correction record stores its version range, affected level, kind, source references, reason and a recorded editorial decision whose SHA-256 scope covers the complete record. Pending, edited-after-approval or approval-before-report records block `content:validate`. The digest proves record integrity only; it is not cryptographic authentication of the named person, so release evidence still requires independently controlled human provenance.

Progress actions are deterministic:

| Change | Action |
| --- | --- |
| Copy, source, localization, visual or explanation only | Preserve completion |
| Answer, category or sorting criterion | Require replay when stored `contentVersion` predates the correction; remove the old best result once |
| Stable semantic level rename | Alias old ID to new ID and preserve the best result |
| Removed level | Remove its stored result |

The compiler writes no policy implicitly during CI. It compares approved corrections with `content/progress-policy.json`; drift fails validation. Production passes that exact policy to `decodeProgress`. Replay entries carry the correction's `toContentVersion`, so a result earned after the correction survives later launches. Legacy v1/v2 progress has unknown provenance and is conservatively treated as predating corrections. Same-schema progress from a newer content version is preserved without downgrade. Rename chains are collapsed across history, and runtime resolves aliases before removal and replay, including rename-then-remove.

# CNT-03 derived asset pipeline

Status: implemented; the current approved vertical slice has no visual assets, so the production pipeline inventory is empty.

Source artwork lives only below `packages/game-content/editorial/source-assets/`. It is never imported by the app. Each pipeline entry records the source SHA-256, deterministic resize/crop settings and one WebP output below `content/assets/`. The corresponding rights record must repeat the exact source hash, binding the approved provenance to the bytes that produced the shipped derivative.

`pnpm content:assets:build` verifies source hashes and writes deterministic derivatives. `pnpm content:assets:audit` rebuilds every derivative in memory with pinned `sharp`, then compares the exact bytes with the committed output. It also checks manifest path/media type/dimensions, source and output existence, rights coverage and approval-scope hash, repository-local proof bytes and checksum, unique/exact filesystem inventories, path/link containment and per-file/aggregate budgets. Untracked or stale source, output and proof files fail the audit. The rights scope is an integrity binding, not authentication of the named reviewer; controlled human evidence remains a release responsibility.

Launch budgets are 128 derived assets, 8 MiB per source, 64 MiB across unique source files, 512 KiB per output, 12 MiB total outputs and 2048 px maximum width or height. Reusing one source for multiple derivatives counts its bytes once. Changing a source, crop, encoder setting, output, manifest entry, rights/proof hash or budget requires a reviewed repository change; CI runs this audit through `content:validate`.

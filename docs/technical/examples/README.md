# Technical contract proofs

Эти файлы проверяют решения до появления production workspace и не являются runtime implementation.

Proof `DEC-01` компилируется без DOM library:

```sh
npx --yes --package typescript@7.0.2 tsc -- --noEmit --strict --target ES2024 --module NodeNext --moduleResolution NodeNext --lib ES2024 docs/technical/examples/core-contracts.ts
```

После `FND-01` тот же invariant обязан проверяться root-командой и отдельным `tsconfig` пакетов `game-contracts`/`game-core`; ad-hoc команда останется только исторически воспроизводимым proof.

# @giid/lain-mnemo

> The memory engine of [Mnemo](https://mnemo.giid.fr) — SQLite + vectors +
> provenance, in a file you own.
>
> First module of the [`@giid/lain-*`](https://mnemo.giid.fr) ecosystem.

[![npm](https://img.shields.io/npm/v/@giid/lain-mnemo.svg)](https://www.npmjs.com/package/@giid/lain-mnemo)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL_3.0-blue.svg)](../../LICENSE)

---

## What this package is

`@giid/lain-mnemo` is the **low-level engine**: it knows about the schema, the
metadata block, the `cosine_sim` SQL function, the runtime-specific SQLite
backends, and the typed error surface.

Most consumers should reach for [`@giid/lain-mnemo-client`](../client) instead —
it wraps this package in a fluent, ergonomic API.

This package is **AGPL-3.0**. If you embed it in a hosted service, that service
must remain open source.

---

## Install

```bash
pnpm add @giid/lain-mnemo
# Node consumers also need a SQLite driver:
pnpm add better-sqlite3
# Browser consumers:
pnpm add sql.js
```

---

## Quick example (Node)

```ts
import { openFile } from '@giid/lain-mnemo';

const db = await openFile('./greg.mnemo');

const meta = db.meta();
console.log(meta);
// {
//   schemaVersion: '1.0.0',
//   embeddingModel: 'nomic-embed-text',
//   embeddingDim: 768,
//   lainFamily: '@giid/lain-mnemo',
//   ...
// }

db.close();
```

## Quick example (browser)

```ts
import { openMemory } from '@giid/lain-mnemo';

const db = await openMemory({ embeddingDim: 384 });
// ... do stuff ...
const bytes = db.serialize();          // Uint8Array of the .mnemo file
db.close();
```

---

## What's in v0

- `MnemoDatabase.open(...)` — open / create files with magic-header validation.
- `db.meta()` — typed read of `mnemo_meta`.
- `db.exec()` / `db.prepare()` / `db.transaction()` — runtime-agnostic SQL.
- `db.registerFunction(...)` — user-defined SQL functions.
- `packEmbedding` / `unpackEmbedding` — `Float32Array` ⇄ BLOB.
- `cosineSimilarity` and the SQL-registered `cosine_sim(a, b)` function.
- `MnemoError` with typed `code` field.
- UUIDv7 helpers per entity type.

Coming in v0.2 (per [CDC §7](../../docs/CDC.md)):
- Episodes / facts / entities CRUD helpers.
- Migrations runner (`mnemo migrate`).
- Open-from-bytes on the Node backend.

---

## Multi-runtime

This package exports two builds chosen automatically:

| Runtime  | Build                     | SQLite backend  |
|----------|---------------------------|-----------------|
| Node     | `dist/index.node.js`      | better-sqlite3  |
| Bun      | `dist/index.node.js`      | better-sqlite3  |
| Browser  | `dist/index.browser.js`   | sql.js (WASM)   |
| Deno     | `dist/index.browser.js`   | sql.js (WASM)   |

See [ADR-0002](../../docs/ADR/0002-multi-runtime-strategy.md) for the rationale.

---

## License

[AGPL-3.0-or-later](../../LICENSE).

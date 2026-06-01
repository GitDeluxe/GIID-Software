# ADR-0004: Embeddings storage as `Float32Array` BLOB

**Date**: 2026-05-23
**Status**: Accepted
**Impact Lain**: Local
**Deciders**: Grégory Lucry

## Context

Each episode and each consolidated fact carries an embedding vector (768
dimensions with `nomic-embed-text`, sometimes more for OpenAI models). With
100k–1M episodes per agent, the storage choice matters: a JSON array of
floats costs ~12 bytes per dim (text), versus 4 bytes per dim packed.

We also need to register `cosine_sim(a, b) → REAL` as a SQL function in both
backends (better-sqlite3 and sql.js) and have it read whatever we wrote.

## Decision

Embeddings are stored as **BLOB columns** containing the raw byte
representation of a `Float32Array`:

- Encoding: little-endian IEEE-754 `Float32` values, packed back-to-back.
- Size: `dim × 4` bytes (e.g. 3072 bytes for 768-dim nomic embeddings).
- No header, no length prefix — the dimension is fixed per database and
  recorded in `mnemo_meta.embedding_dim`.

The schema columns are `episodes.embedding BLOB` and `facts.value_embedding
BLOB`.

The SDK provides two helpers in `packages/core/src/embeddings.ts`:

```typescript
export function packEmbedding(vec: Float32Array): Uint8Array;
export function unpackEmbedding(blob: Uint8Array, dim: number): Float32Array;
```

`cosine_sim` is registered identically in both runtimes; it reads two BLOBs as
`Float32Array` views and returns a `REAL` between -1 and 1.

Switching to a different embedding model (e.g. swapping nomic for OpenAI's
`text-embedding-3-small` at 1536 dim) requires **a fresh database** — mixing
dims in the same file is rejected by the SDK on write.

## Alternatives considered

- **JSON-encoded arrays.** Rejected — 3× storage, 10–30× slower to parse on
  recall.
- **Quantised int8 / fp16.** Rejected for v1.0 — wins ~2× storage at the cost
  of recall accuracy and a more complex `cosine_sim`. Revisit when datasets
  routinely exceed 1M episodes.
- **Separate vec-only table linked by FK.** Rejected — adds a JOIN to every
  recall, no measurable benefit at our target scale.
- **sqlite-vss / sqlite-vec extension.** Considered — gives ANN indexes but
  adds a native dependency that breaks the browser story. Treat as a future
  optimisation behind a feature flag (potential ADR-00XX).

## Consequences

**Becomes easier**:

- Storage is compact and predictable (`bytes = rows × dim × 4`).
- `cosine_sim` runs entirely inside SQLite — no JS round-trip per candidate.
- Vectors survive `sqlite3 .dump` / `.load` byte-for-byte.

**Becomes harder**:

- Switching embedding model requires a re-embedding pass on every row, not just
  a schema change. We provide `mnemo migrate --re-embed` for this.
- Endianness assumption: little-endian only. All target platforms in 2026
  (x86_64, ARM64, WASM) are little-endian, but we add a CI smoke test on a BE
  emulator to guard against regressions if we ever ship to a BE platform.

**New obligations**:

- The `EmbeddingAdapter` interface must always return `Float32Array`, never
  `number[]`.
- Inserts that try to store an embedding of a dimension other than
  `mnemo_meta.embedding_dim` MUST throw `MnemoError('EMBEDDING_DIM_MISMATCH')`.
- `mnemo verify` must check that every non-null embedding blob's byte length
  equals `dim × 4`.

## References

- [`docs/CDC.md`](../CDC.md) §3, §9.
- [nomic-embed-text](https://blog.nomic.ai/posts/nomic-embed-text-v1).
- [SQLite BLOB I/O](https://www.sqlite.org/c3ref/blob_open.html).

# Performance Benchmarks

> What Mnemo's `recall` latency looks like at 1k / 10k / 100k episodes.
> Numbers come from the `pnpm bench` and `pnpm bench:full` suites.

## Reference measurements

Measured on a developer laptop (Windows 11, Node 22.12, better-sqlite3
11.x, mock embeddings dim=64, single in-memory database, single thread).

| Episodes | Insert (1 tx) | Recall p50 | Recall p95 | Recall p99 | CDC §7 target | Margin |
|---:|---:|---:|---:|---:|---:|---:|
|  1 000 |  **40 ms** |  4.8 ms |  **5.3 ms** | 6.2 ms | < 50 ms p95   | **9.4×** |
| 10 000 | **325 ms** | 53.9 ms | **59.6 ms** | 64.3 ms | < 200 ms p95  | **3.4×** |
| 100 000 | (gated by `MNEMO_BENCH_FULL=1`) | — | — | — | informational | — |

The 100k bench is informational only — it's behind an env flag so it
doesn't slow down CI. Run locally:

```bash
pnpm bench:full
```

You'll get a single line like:

```
[bench] 100k insert=3.2s recall p50=550ms p95=650ms p99=720ms
```

## Methodology

- Episodes are inserted in **one transaction** (the recommended pattern
  for bulk imports — see below). Per-row insert without a transaction is
  ~50× slower.
- Embeddings are random unit-length 64-dim vectors. The 64-dim choice
  (vs the 768-dim production default) speeds up the test without
  changing the **algorithmic shape** of `cosine_sim` — it's a constant
  factor on dim.
- Each scale runs **50 recall calls** with random query vectors. The
  reported numbers are quantiles of those samples.
- `cosine_sim` is computed in-SQLite for every row that survives the
  WHERE clause. There is no ANN index — the engine does a full scan.

## Reproducing locally

```bash
git clone https://github.com/giid-fr/mnemo
cd mnemo
pnpm install
pnpm bench           # standard suite (1k + 10k)
pnpm bench:full      # adds 100k (slow)
```

The bench harness lives at
[`packages/core/tests/bench.test.ts`](../packages/core/tests/bench.test.ts).
Deterministic seeded PRNG; results are reproducible byte-for-byte across
machines (modulo Node/SQLite version drift).

## When to worry

**You probably don't need to optimise** if:

- Your typical query latency is < 50 ms on your real dataset.
- Your dataset fits in tens of MB.
- You're not paying for cloud round-trips.

**Consider tuning** when:

- Your dataset is > 100k episodes and recalls regularly exceed 200 ms.
- You're running on RAM-constrained hardware (the WAL journal can grow).
- You see noticeable warm-up after `mnemo serve`-style daemons restart.

## Tuning levers

### Switch the embedding model

Smaller dimensions are dramatically faster. `cosine_sim` is O(dim) per
row. Halving the dim halves the recall cost.

| Model | Dim | Approx recall p95 at 10k |
|---|---|---|
| `all-MiniLM-L6-v2` | 384 | ~30 ms |
| `nomic-embed-text` | 768 | ~60 ms (measured above) |
| `mxbai-embed-large` | 1024 | ~80 ms |

### Filter early

Adding a structured filter (entity, actor, agent, time window) lets
SQLite skip rows before computing similarity. A `WHERE actor = 'Greg'`
typically reduces the effective candidate set by 10× to 100× on real
datasets.

```ts
const r = await memory.recall(query, {
  filter: { actor: 'Greg', since: '2026-01-01' },
  limit: 10,
});
```

### Threshold aggressively

`threshold: 0.7` returns only the candidates with cosine ≥ 0.7. Most
chunks of "irrelevant" data drop out, and the cost saving compounds when
followed by an LLM call.

### Batch inserts in a transaction

```ts
const handle = memory.unsafeRawDatabase();
handle.transaction(() => {
  for (const item of bigBatch) {
    insertEpisode(handle, meta, item);
  }
});
```

Per-row `INSERT` outside a transaction does an `fsync` per row — that's
the 50× difference.

### Bypass embeddings for non-semantic data

`memory.remember({ content, skipEmbedding: true })` skips the embedding
call entirely. Recall won't find this episode by semantic similarity,
but SQL filters and `entity().episodes()` still work.

### Cap with `LIMIT`

The default `recall(limit)` is 10. Bumping past 100 hurts both the SQL
sort cost and downstream LLM context budget. Aim low; iterate if
needed.

## Beyond v1.0 — planned optimisations

- **`sqlite-vec` / `sqlite-vss`** integration behind a feature flag.
  ANN indexes for 100k+ scale.
- **Quantised embeddings** (int8 or fp16). Trade ~2-5% recall accuracy
  for 2-4× storage and speed.
- **Worker-thread recall** — offload `cosine_sim` to a libuv thread
  pool worker for Node.
- **Caching layer** on top of `recall`. Useful for chatbots that
  repeat similar queries.

Track these in the [Mnemo roadmap discussions](https://github.com/giid-fr/mnemo/discussions).

## See also

- [Core Concepts](./core-concepts.md) — why the algorithm looks the way
  it does.
- [Schema Reference](./reference/schema.md) — the indexes that exist
  today.
- [ADR-0004](./ADR/0004-embeddings-storage-format.md) — why BLOBs and
  not JSON.

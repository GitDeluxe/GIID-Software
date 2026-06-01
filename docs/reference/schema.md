# Schema Reference

> The canonical SQL Mnemo applies to every `.mnemo` file at creation.
> Source of truth: [`packages/core/src/schema.sql`](../../packages/core/src/schema.sql).
> This page is the human-friendly walkthrough.

`.mnemo` is a **standard SQLite file**. Open it in DB Browser, sqlite3
CLI, DataGrip — any tool that speaks SQLite works.

---

## PRAGMAs (applied once per `open`)

```sql
PRAGMA foreign_keys = ON;       -- enforce REFERENCES
PRAGMA journal_mode = WAL;      -- write-ahead log (no-op on :memory:)
PRAGMA synchronous = NORMAL;    -- safe + fast on consumer SSDs
```

PRAGMAs run **outside** the schema-bootstrap transaction
(better-sqlite3 silently no-ops journal-mode changes inside a tx).

---

## L1 — `entities`

```sql
CREATE TABLE entities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid        TEXT UNIQUE NOT NULL,            -- UUIDv7 (time-ordered)
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL,                   -- person | place | concept | project | …
  aliases     TEXT,                            -- JSON array
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(name, kind)
);
CREATE INDEX idx_entities_kind ON entities(kind);
CREATE INDEX idx_entities_uuid ON entities(uuid);
```

Natural key: `(name, kind)`. Upserts (via `upsertEntity`) merge aliases
additively.

---

## L2 — `episodes`

```sql
CREATE TABLE episodes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid         TEXT UNIQUE NOT NULL,
  occurred_at  TIMESTAMP NOT NULL,
  recorded_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  agent        TEXT NOT NULL,
  actor        TEXT,
  content      TEXT NOT NULL,
  embedding    BLOB,                                              -- Float32 LE, dim × 4 bytes
  confidence   REAL DEFAULT 1.0 CHECK(confidence BETWEEN 0 AND 1),
  source_ref   TEXT,
  metadata     TEXT                                               -- JSON, free-form
);
CREATE INDEX idx_episodes_occurred ON episodes(occurred_at);
CREATE INDEX idx_episodes_actor    ON episodes(actor);
CREATE INDEX idx_episodes_agent    ON episodes(agent);
```

Embeddings are stored as raw little-endian Float32 sequences (no header,
no length prefix). The dimension is fixed per file via
`mnemo_meta.embedding_dim`. See [ADR-0004](../ADR/0004-embeddings-storage-format.md).

---

## L3 — `facts`

```sql
CREATE TABLE facts (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid            TEXT UNIQUE NOT NULL,
  entity_id       INTEGER REFERENCES entities(id) ON DELETE CASCADE,
  predicate       TEXT NOT NULL,
  value           TEXT NOT NULL,
  value_embedding BLOB,
  support_count   INTEGER DEFAULT 1,
  confidence      REAL DEFAULT 1.0,
  first_seen      TIMESTAMP NOT NULL,
  last_seen       TIMESTAMP NOT NULL,
  decay_score     REAL DEFAULT 1.0,
  status          TEXT DEFAULT 'active',                          -- active | contradicted | retired | forgotten
  revision        INTEGER DEFAULT 1,
  parent_id       INTEGER REFERENCES facts(id),
  UNIQUE(entity_id, predicate, value, revision)
);
CREATE INDEX idx_facts_entity    ON facts(entity_id);
CREATE INDEX idx_facts_predicate ON facts(predicate);
CREATE INDEX idx_facts_status    ON facts(status);
CREATE INDEX idx_facts_decay     ON facts(decay_score);
```

Re-inserting the same `(entity_id, predicate, value, revision=1)` while
the row is `'active'` **reinforces** it via the SDK
(`support_count++`, `confidence += 0.05`, …).

The `parent_id` chain enables versioning (`FactHandle.history()`).

---

## L4 — `provenance`

```sql
CREATE TABLE provenance (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_id      INTEGER NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
  episode_id   INTEGER REFERENCES episodes(id),
  operation    TEXT NOT NULL,           -- create | reinforce | contradict | retire | forget | fork | merge | purge
  agent        TEXT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes        TEXT
);
CREATE INDEX idx_provenance_fact    ON provenance(fact_id);
CREATE INDEX idx_provenance_episode ON provenance(episode_id);
```

**No fact is ever mutated without a matching provenance row** — that's
Mnemo's auditability contract, enforced at the SDK boundary by every
mutation function (`insertFact`, `forgetFact`, `retireFact`,
`insertContradiction`).

The `ON DELETE CASCADE` means `purge` removes provenance with the fact.
That's a known limitation in v1.0.x — see
[ADR-0006](../ADR/0006-purge-and-provenance-preservation.md) for the
v1.1 plan that drops `NOT NULL` to preserve orphan provenance.

---

## L5 — `contradictions`

```sql
CREATE TABLE contradictions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_a_id    INTEGER NOT NULL REFERENCES facts(id),
  fact_b_id    INTEGER NOT NULL REFERENCES facts(id),
  detected_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolution   TEXT,                                              -- a_wins | b_wins | both_valid | unresolved
  resolved_by  TEXT,
  resolved_at  TIMESTAMP
);
```

Resolution side-effects (full table in
[ADR-0005](../ADR/0005-contradiction-model.md)):

| Resolution    | Effect on loser    | Effect on winner |
|---------------|--------------------|--------------------|
| `a_wins`      | B → `contradicted` | A unchanged        |
| `b_wins`      | A → `contradicted` | B unchanged        |
| `both_valid`  | none               | none               |
| `unresolved`  | none               | none               |

---

## L6 — `mnemo_meta`

```sql
CREATE TABLE mnemo_meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);
```

Reserved keys (always present, populated by the SDK at `init`):

| Key | Value |
|---|---|
| `schema_version` | Semver of the schema (e.g. `1.0.0`) |
| `embedding_model` | Model name (e.g. `nomic-embed-text`) |
| `embedding_dim` | Vector dimension (e.g. `768`) |
| `created_at` | ISO timestamp |
| `mnemo_version` | SDK version that initialised the file |
| `lain_family` | Always `@giid/lain-mnemo` — the **magic header** |

The Lain family check is **the first thing** the SDK validates on
`open()`. A file whose `lain_family` differs is rejected with
`MnemoError('LAIN_FAMILY_MISMATCH')`.

Custom keys (anything not in the reserved set) round-trip through
`MnemoMeta.custom`.

---

## Views

Three convenience views ship with the schema:

### `v_active_facts`

```sql
CREATE VIEW v_active_facts AS
SELECT f.*, e.name AS entity_name, e.kind AS entity_kind
FROM facts f
JOIN entities e ON f.entity_id = e.id
WHERE f.status = 'active'
ORDER BY f.confidence DESC, f.decay_score DESC;
```

### `v_recent_episodes`

```sql
CREATE VIEW v_recent_episodes AS
SELECT * FROM episodes
ORDER BY occurred_at DESC
LIMIT 100;
```

### `v_fact_with_provenance`

```sql
CREATE VIEW v_fact_with_provenance AS
SELECT
  f.uuid AS fact_uuid,
  e.name AS entity,
  f.predicate,
  f.value,
  f.confidence,
  f.support_count,
  GROUP_CONCAT(p.agent || '@' || p.created_at, ' | ') AS provenance_chain
FROM facts f
JOIN entities e ON f.entity_id = e.id
LEFT JOIN provenance p ON p.fact_id = f.id
GROUP BY f.id;
```

---

## User-defined SQL functions

`cosine_sim(a BLOB, b BLOB) → REAL` — cosine similarity between two
packed embedding blobs. Registered on every `open()` using the file's
`embedding_dim` (so opening a 1536-dim file gets a 1536-aware function,
opening a 768-dim file gets a 768-aware one). Returns `NULL` if either
operand is NULL.

You can use it directly in `memory.sql\`...\``:

```ts
const queryEmbedding = await adapter.embed("Greg's preferences");
const rows = await memory.sql`
  SELECT content, cosine_sim(embedding, ${packEmbedding(queryEmbedding)}) AS sim
  FROM episodes
  WHERE embedding IS NOT NULL
  ORDER BY sim DESC
  LIMIT 10
`;
```

(Or just call `memory.recall(...)` — same thing, less ceremony.)

---

## Triggers (planned for v1.1)

The v1.0 schema ships no triggers. Two are planned for v1.1:

- `trg_facts_touch_last_seen` — updates `facts.last_seen` whenever a
  related row in `provenance` is inserted.
- `trg_provenance_auto_log` — enforces the "no mutation without
  provenance" invariant at the DB layer (in addition to the SDK boundary
  it lives at today).

Decay-score updating is **not** trigger-based; it'll be a periodic
job invoked manually or via the future `lain-agent` orchestrator.

---

## Migrations

Migration files live in
[`packages/core/src/migrations/`](../../packages/core/src/migrations/),
integer-prefixed. None ship in v1.0.0. See
[ADR-0003](../ADR/0003-schema-versioning.md) for the policy.

Apply with:

```bash
mnemo migrate ./my.mnemo --to=1.1.0
```

---

## Round-tripping with raw SQLite tools

Because `.mnemo` is just a SQLite file, you can manipulate it without
Mnemo:

```bash
# Dump as plain SQL
sqlite3 ./greg.mnemo .dump > greg.sql

# Restore on another machine
sqlite3 ./new.mnemo < greg.sql

# Pretty-print the schema
sqlite3 ./greg.mnemo .schema

# Quick stats
sqlite3 ./greg.mnemo "SELECT 'episodes' AS t, COUNT(*) FROM episodes UNION ALL SELECT 'facts', COUNT(*) FROM facts;"
```

Just remember: writes done outside the SDK **bypass the provenance
contract**. Use raw SQLite for inspection; reach for the SDK or CLI for
mutations.

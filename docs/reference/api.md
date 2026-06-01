# API Reference

> The `Mnemo` class — fluent SDK on top of `@giid/lain-mnemo`. Most
> consumers should reach for this. The lower-level engine API lives in
> the [core README](../../packages/core/README.md) and via TSDoc inline.

```ts
import { Mnemo } from '@giid/lain-mnemo-client';
```

---

## Constructor / lifecycle

### `Mnemo.open(path, opts)`

```ts
static async open(path: string, opts: MnemoOpenOptions): Promise<Mnemo>
```

Open or create a `.mnemo` file.

```ts
const memory = await Mnemo.open('./greg.mnemo', {
  agent: 'claude-code',
  embeddings: new OllamaAdapter(),
  // (optional, applied only when the file is freshly created:)
  embeddingDim: 768,
  embeddingModel: 'nomic-embed-text',
  mnemoVersion: '0.1.0',
});
```

- `path` may be `':memory:'` for an ephemeral in-process database.
- `embeddings` defaults to `MockAdapter` (tests-only, deterministic).
- Throws `MnemoError('LAIN_FAMILY_MISMATCH')` if the file isn't a Mnemo
  file, `MnemoError('SCHEMA_MISMATCH')` if version is incompatible,
  `MnemoError('EMBEDDING_DIM_MISMATCH')` if the adapter's `dim` differs
  from the file's `mnemo_meta.embedding_dim`.

### `Mnemo.import(bytes, opts)`

```ts
static async import(
  bytes: Uint8Array,
  opts: { agent: string; embeddings?: EmbeddingAdapter },
): Promise<Mnemo>
```

Open a Mnemo database from a previously-exported byte stream. Materialises
the bytes to a per-handle temp file (cleaned up on `.close()`).

### `memory.close()`

```ts
async close(): Promise<void>
```

Close the file handle. Idempotent. Also cleans up the temp directory if
the memory was opened via `Mnemo.import()`.

### `memory.describe()`

```ts
describe(): MnemoMeta
```

Read the `mnemo_meta` block as a typed object.

---

## Writing

### `memory.remember(input)`

```ts
async remember(input: RememberInput): Promise<RememberResult>
```

Record an episode. Computes the embedding via the adapter and, optionally,
upserts the corresponding entity + fact.

```ts
interface RememberInput {
  content: string;                       // required, non-empty
  actor?: string;                        // who it's about
  occurredAt?: Date | string;            // default: new Date()
  source?: string;                       // chat-id, URL, doc-id, …
  agent?: string;                        // overrides Mnemo.open's agent
  confidence?: number;                   // [0, 1], default: 1.0
  metadata?: Record<string, unknown>;    // JSON-serialised
  extract?: {
    entity: string;
    entityKind?: string;                 // default: 'concept'
    predicate: string;
    value: string;
  };
  skipEmbedding?: boolean;               // bulk-import escape hatch
}

interface RememberResult {
  episodeUuid: EpisodeUuid;
  factUuid?: FactUuid;                   // present iff extract was provided
  entityUuid?: EntityUuid;               // same
}
```

When `extract` is supplied, the SDK additionally:

1. Upserts the entity (idempotent by `(name, kind)`).
2. Embeds the `value` string.
3. Inserts or reinforces the matching fact.
4. Logs a `create` (or `reinforce`) provenance row linked to the episode.

### `memory.forget(uuid, opts?)`

```ts
forget(uuid: FactUuid, opts?: { reason?: string }): void
```

Soft-delete a fact at the user's request. Status → `'forgotten'`. The
row stays for audit; a `forget` provenance entry is logged.

### `memory.retire(uuid, opts?)`

```ts
retire(uuid: FactUuid, opts?: { reason?: string }): void
```

Mark a fact as retired (no longer relevant, no contradiction). Idempotent.

### `memory.purge(uuid)`

```ts
purge(uuid: FactUuid): void
```

**Irreversible** hard-delete. Removes the fact row and its provenance
(in v1.0.x — see [ADR-0006](../ADR/0006-purge-and-provenance-preservation.md)
for the v1.1 plan that preserves orphan provenance).

### `memory.contradict(a, b, opts)`

```ts
contradict(
  factA: FactUuid,
  factB: FactUuid,
  opts: { resolution: 'a_wins' | 'b_wins' | 'both_valid' | 'unresolved'; notes?: string }
): number  // returns contradictions.id
```

Record an explicit contradiction. See [ADR-0005](../ADR/0005-contradiction-model.md)
for resolution side-effects.

---

## Reading

### `memory.recall(query, opts?)`

```ts
async recall(query: string, opts?: RecallOptions): Promise<RecallResult[]>
```

Semantic search. Embeds the query, runs `cosine_sim` in SQLite, returns
ranked results.

```ts
interface RecallOptions {
  limit?: number;        // default: 10
  threshold?: number;    // default: 0 (no threshold)
  filter?: {
    entity?: string;
    actor?: string;
    agent?: string;
    status?: 'active' | 'contradicted' | 'retired' | 'forgotten';
    since?: Date | string;
    until?: Date | string;
  };
  target?: 'episodes' | 'facts';  // default: 'episodes'
}

type RecallResult =
  | { kind: 'episode'; episode: EpisodeRow; similarity: number }
  | { kind: 'fact';    fact:    FactRow;    similarity: number };
```

### `memory.sql\`...\``

The power-user escape hatch. **Tagged template** — every `${value}` is
automatically converted to a `?` placeholder, so SQL injection is
structurally impossible:

```ts
const name = "Greg' OR '1' = '1";   // would-be injection
const rows = await memory.sql<{ value: string }>`
  SELECT value FROM facts
  WHERE entity_id = (SELECT id FROM entities WHERE name = ${name})
`;
// → 0 rows; the malicious string is bound as a literal.
```

`SELECT` / `WITH` / `PRAGMA` queries return rows; INSERT/UPDATE/DELETE
execute and return `[]`.

### `memory.entity(name, kind?)`

```ts
entity(name: string, kind?: string): EntityHandle
```

Returns a handle on an entity (creates it if missing).

```ts
class EntityHandle {
  readonly uuid: EntityUuid;
  readonly name: string;
  readonly row: EntityRow;

  facts(opts?: ListFactsOptions): FactRow[];
  episodes(opts?: ListEpisodesOptions): EpisodeRow[];

  async assert(predicate: string, value: string, opts?: {
    confidence?: number; skipEmbedding?: boolean;
  }): Promise<FactUuid>;
}
```

### `memory.fact(uuid)`

```ts
fact(uuid: FactUuid): FactHandle | undefined
```

```ts
class FactHandle {
  readonly uuid: FactUuid;
  readonly status: FactStatus;
  readonly row: FactRow;

  provenance(): ProvenanceRow[];
  history(): FactRow[];          // walks parent_id chain, oldest-first
  entity(): EntityRow | undefined;
  refresh(): FactRow | undefined;
}
```

### `memory.entities()` / `memory.episodes()` / `memory.contradictions()`

Paginated, filterable listings — see TSDoc for the exact `ListXxxOptions`
shapes.

### `memory.contradictionsFor(uuid)`

Every contradiction row that involves the given fact (on either side).

---

## Export / Import

### `memory.export()`

```ts
export(): Uint8Array
```

Serialise the entire database to a byte buffer (the raw SQLite file
bytes). Suitable for `localStorage`, IndexedDB, downloads, `git lfs`,
encryption.

### `Mnemo.import(bytes, opts)`

See above (under Constructor / lifecycle).

---

## Error handling

Every failure mode is represented by a `MnemoError` with a typed `code`:

```ts
import { MnemoError, isMnemoError } from '@giid/lain-mnemo-client';

try {
  await memory.remember({ content: '' });
} catch (err) {
  if (isMnemoError(err, 'INVALID_ARGUMENT')) {
    // ...
  }
  throw err;
}
```

Codes:

| Code | When |
|---|---|
| `INVALID_FILE` | The file doesn't exist or isn't a SQLite database |
| `NOT_A_MNEMO_FILE` | `mnemo_meta` table is missing |
| `LAIN_FAMILY_MISMATCH` | File belongs to a different Lain module |
| `SCHEMA_MISMATCH` | Schema version incompatible with this SDK |
| `EMBEDDINGS_UNAVAILABLE` | Adapter could not reach its backend |
| `EMBEDDING_DIM_MISMATCH` | Vector dim differs from file's `embedding_dim` |
| `CONTRADICTION_UNRESOLVED` | Two conflicting facts with no resolution strategy |
| `INVALID_ARGUMENT` | Bad input (empty content, out-of-range confidence, …) |
| `SQL_ERROR` | A raw SQL statement failed |
| `UNSUPPORTED_RUNTIME` | The runtime doesn't support the requested backend |
| `INTERNAL_ERROR` | Invariant violation — please file an issue |

---

## Type re-exports

The client package re-exports every type a consumer might need from the
engine, so a single `import` is enough:

```ts
import type {
  AgentName, ContradictionResolution, ContradictionRow,
  EntityRow, EntityUuid, EpisodeRow, EpisodeUuid,
  FactRow, FactStatus, FactUuid, LainFamily,
  MnemoErrorCode, MnemoInitOptions, MnemoMeta, MnemoMetaKey,
  ProvenanceOperation, ProvenanceRow, RecallFilter,
  Runtime, SchemaVersion,
} from '@giid/lain-mnemo-client';
```

---

## See also

- [Core Concepts](../core-concepts.md) — the five layers explained.
- [CLI Reference](./cli.md) — the same surface, from the terminal.
- [Schema Reference](./schema.md) — the canonical SQL.
- [Recipes](../recipes/) — integration walkthroughs.

# Core Concepts

> The five layers of Mnemo's memory model, and how to reason about them.

Mnemo stores everything in **one SQLite file**, but it organises that file
into five conceptual layers. Each one has a single, well-defined job. Once
you internalise the layers, the rest of the API falls into place.

```
┌──────────────────────────────────────────────────────────┐
│                       mnemo_meta                          │  L6  – magic header (lain_family, schema_version, …)
├──────────────────────────────────────────────────────────┤
│                     contradictions                        │  L5  – explicit conflict records
├──────────────────────────────────────────────────────────┤
│                       provenance                          │  L4  – audit trail; every fact mutation
├──────────────────────────────────────────────────────────┤
│              facts  (consolidated, mutable)               │  L3  – `(entity, predicate, value)` triples
├──────────────────────────────────────────────────────────┤
│             episodes  (dated, immutable)                  │  L2  – raw observations + embeddings
├──────────────────────────────────────────────────────────┤
│                       entities                            │  L1  – people, places, concepts, …
└──────────────────────────────────────────────────────────┘
```

The arrows of dependency go **upward**: facts reference entities;
provenance references facts and episodes; contradictions reference facts.

---

## L1 — Entities

> "What does the AI know about?"

An **entity** is a thing the agent keeps facts about. It has a natural key
`(name, kind)` — for example `('Greg', 'person')`, `('Saint-Maurice',
'place')`, `('Mnemo', 'project')`.

Default `kind` is `'concept'`. Pick any string that fits your domain;
Mnemo does not impose an ontology.

```ts
const greg = memory.entity('Greg', 'person'); // upsert
console.log(greg.uuid); // UUIDv7 — time-ordered for index locality
```

Upserting is **idempotent**: calling `entity('Greg', 'person')` ten times
returns the same row ten times.

---

## L2 — Episodes

> "What happened?"

An **episode** is a dated, immutable observation written by an agent.
Episodes are the rawest layer — everything else is derived from them by
consolidation.

| Field         | Meaning                                                   |
|---------------|-----------------------------------------------------------|
| `occurred_at` | When the observed thing happened                          |
| `recorded_at` | When Mnemo received the write (defaults to `now()`)       |
| `agent`       | Who wrote it (`claude-code`, `openclaw`, `user`, …)       |
| `actor`       | Who/what it is about (may be null for ambient signals)    |
| `content`     | The raw text                                              |
| `embedding`   | Float32 vector of `content`, packed as BLOB (ADR-0004)    |
| `confidence`  | `[0, 1]` — how sure the agent was at write time           |
| `source_ref`  | Free-form pointer (URL, chat-id, doc-id, …)               |
| `metadata`    | JSON blob for application-specific extensions             |

```ts
await memory.remember({
  content: 'Geny mentioned Vietnamese cuisine in the chat',
  actor: 'Geny',
  occurredAt: new Date('2026-05-15T14:32:00Z'),
  source: 'slack-msg-9241',
  confidence: 0.8,
});
```

Episodes are **never mutated**. To correct an erroneous episode, write a
new one whose content explicitly retracts the previous claim — then use
contradictions (L5) to mark the conflict.

---

## L3 — Facts

> "What does the AI now believe?"

A **fact** is a consolidated semantic claim of the form
`(entity, predicate, value)`. Facts are mutable, versioned (via
`parent_id`), and carry several useful scores:

| Field           | Meaning                                                            |
|-----------------|--------------------------------------------------------------------|
| `predicate`     | The verb / relation (`prefers`, `lives_in`, `works_at`, …)         |
| `value`         | The right-hand side of the triple                                  |
| `support_count` | How many episodes (or reinforces) back this fact                   |
| `confidence`    | `[0, 1]` — bumped on reinforce                                     |
| `first_seen` / `last_seen` | When the fact was first / most recently confirmed       |
| `decay_score`   | `[0, 1]` — automatic decrease over time (v1.1+ via triggers)       |
| `status`        | `active` \| `contradicted` \| `retired` \| `forgotten`             |
| `revision`      | Integer, starts at 1                                                |
| `parent_id`     | FK to previous revision (NULL for revision 1)                       |

### Reinforce semantics

Inserting a fact whose `(entity, predicate, value, revision)` already
exists and is `active` **reinforces** it:

```
support_count++
last_seen      = now()
confidence    += 0.05  (capped at 1.0)
decay_score    = 1.0   (reset)
```

A `reinforce` provenance row is logged. This is how a fact that you keep
re-hearing rises naturally in confidence.

### Lifecycle

- **retire** — "no longer relevant" (e.g. someone moved). Status →
  `retired`. Reversible by upserting again.
- **forget** — user-requested soft delete. Status → `forgotten`. Stays
  on disk for audit.
- **contradict** — programmatic resolution of a conflict (see L5).
- **purge** — irreversible hard delete (loses provenance in v1.0.x; see
  [ADR-0006](./ADR/0006-purge-and-provenance-preservation.md)).

---

## L4 — Provenance

> "Why does the AI believe this?"

Every mutation of a fact writes a row into `provenance`. **There is no
way to mutate a fact without leaving a trace** — that's the contract that
makes Mnemo auditable.

```sql
provenance (id, fact_id, episode_id, operation, agent, created_at, notes)
```

`operation` is one of: `create`, `reinforce`, `contradict`, `retire`,
`forget`, `fork`, `merge`. Each operation maps to exactly one SDK call
(`insertFact`, `forgetFact`, etc.) and the SDK refuses to mutate without
recording the agent name.

To see the chain:

```bash
mnemo audit ./my.mnemo <fact-uuid>
```

Or programmatically:

```ts
const fact = memory.fact(uuid);
const trace = fact?.provenance();
//   → [{ operation: 'create',    agent: 'claude-code', created_at: …, notes: null },
//      { operation: 'reinforce', agent: 'user',        created_at: …, notes: 'confirmed verbally' },
//      ...]
```

---

## L5 — Contradictions

> "When two facts about the same entity disagree."

When two facts about the same entity carry incompatible values, you can
record the conflict explicitly:

```ts
memory.contradict(factA, factB, {
  resolution: 'b_wins',
  notes: 'B is the more recent observation',
});
```

Resolution effects (full table in
[ADR-0005](./ADR/0005-contradiction-model.md)):

| Resolution     | Loser's status         | Winner's status |
|----------------|------------------------|-----------------|
| `a_wins`       | B → `contradicted`     | A unchanged     |
| `b_wins`       | A → `contradicted`     | B unchanged     |
| `both_valid`   | unchanged              | unchanged       |
| `unresolved`   | unchanged              | unchanged       |

Both facts stay on disk — no destructive write. The Inspector's
**Contradictions** screen surfaces every conflict and lets you replay the
audit chain.

**Detection** (auto-flagging contradictions) is **not** a v1.0 feature.
v1.0 only **records** the conflicts you assert. Auto-detection lands in
v1.1+ via a consolidation worker.

---

## L6 — `mnemo_meta`

> "What kind of file am I?"

The first thing Mnemo reads on every `.open()`. Carries:

- `lain_family` — must equal `'@giid/lain-mnemo'`, otherwise the SDK
  refuses to open the file. This is the **magic header** check
  (ADR-0003).
- `schema_version` — semver string, compared to the SDK's compile-time
  `SCHEMA_VERSION`.
- `embedding_model` — human-readable label, e.g. `'nomic-embed-text'`.
- `embedding_dim` — vector dimension. **Immutable** for a given file:
  switching models requires re-embedding via `mnemo migrate --re-embed`
  (v1.1+).
- `created_at`, `mnemo_version` — provenance for the file itself.

Custom keys are allowed under `mnemo_meta.custom` — useful for
application-specific config (e.g. "this `.mnemo` belongs to user 42").

---

## Putting it together

A typical write flow:

```
User says: "Greg moved to Saint-Maurice last week"
            │
            ▼
memory.remember({
  content: "Greg moved to Saint-Maurice last week",
  actor: "Greg",
  extract: { entity: "Greg", predicate: "lives_in", value: "Saint-Maurice" }
})
            │
            ├── L1: upsertEntity('Greg', 'person') → entity row
            ├── L2: insertEpisode(content, embedding(content)) → episode row
            ├── L3: insertFact(entity_id, 'lives_in', 'Saint-Maurice') → fact row
            └── L4: logProvenance(fact_id, 'create', agent='claude-code', episode_id=…)
```

A typical read flow (`memory.recall("where does Greg live?")`):

```
Query string
    │
    ▼ adapter.embed()
[query embedding]
    │
    ▼  WITH scored AS (
       SELECT e.*, cosine_sim(e.embedding, ?) AS similarity
       FROM episodes e
       WHERE e.embedding IS NOT NULL
     )
     SELECT * FROM scored
     WHERE similarity >= ?
     ORDER BY similarity DESC
     LIMIT ?
    │
    ▼
[ranked episodes]
```

That's it. Five layers, two flows, no magic.

---

## What this isn't

Mnemo is intentionally **not** several things — see [§11 of the
CDC](./CDC.md):

| ❌ Not | ✅ Is |
|--------|--------|
| A generic vector store | A structured memory for AI agents |
| A cloud service | A local file |
| A PostgreSQL replacement | A specialised companion |
| A RAG library | A memory layer **underneath** RAG |
| A "remember everything" tool | A "remember intentionally and auditably" tool |
| Single-agent-only | Designed for multi-agent shared memory |
| An isolated project | The first module of `@giid/lain-*` |

---

## See also

- **[ADR-0003](./ADR/0003-schema-versioning.md)** — schema evolution rules.
- **[ADR-0004](./ADR/0004-embeddings-storage-format.md)** — why embeddings
  are BLOBs.
- **[ADR-0005](./ADR/0005-contradiction-model.md)** — resolution
  side-effects.
- **[ADR-0006](./ADR/0006-purge-and-provenance-preservation.md)** —
  `purge` vs. `forget`.
- **[Schema Reference](./reference/schema.md)** — the canonical SQL.
- **[Glossary](./glossaire.md)** — vocabulary, in French.

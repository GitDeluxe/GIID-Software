# Migrating from mem0

> Both projects target "AI agent memory" but differ at the file/cloud
> boundary, the audit model, and the licensing posture. This guide
> covers the practical port.

## TL;DR

| Concept (mem0) | Equivalent in Mnemo |
|---|---|
| `Memory.add(content, user_id=…)` | `memory.remember({ content, actor })` |
| `Memory.search(query, user_id=…, limit=…)` | `memory.recall(query, { filter: { actor }, limit })` |
| `Memory.get_all(user_id=…)` | `memory.entity(actor).episodes()` |
| `Memory.update(memory_id, data)` | `memory.fact(uuid)` + `entity.assert()` (semantic update via reinforce) |
| `Memory.delete(memory_id)` | `memory.forget(uuid)` (soft) or `memory.purge(uuid)` (hard) |
| `Memory.history(memory_id)` | `memory.fact(uuid).provenance()` |
| User-id namespacing | Use `actor` field + `entity` filters |
| Cloud-hosted vector DB | Local `.mnemo` file (a standard SQLite file) |
| OpenAI embeddings by default | Ollama by default (offline), OpenAI opt-in |

## Step-by-step port

### 1. Schema mapping

mem0 stores memories as records keyed by `memory_id`, scoped by
`user_id` / `agent_id` / `run_id`. Mnemo separates this into three
layers:

- The **user / agent / run** identifier → Mnemo's `episodes.actor`
  and `episodes.agent`.
- The **textual memory** → `episodes.content`.
- The **structured claim** (when mem0 LLM-extracts one) →
  `facts.(predicate, value)` linked to an `entity`.

mem0 stores embeddings in an external vector DB (Qdrant, Chroma,
Pinecone, …). Mnemo stores them inline in `episodes.embedding`
(BLOB), so there's only one source of truth.

### 2. Export from mem0

```python
# mem0 side — assuming you're on the OSS client.
from mem0 import Memory
m = Memory()
all_records = m.get_all()  # list[dict]
with open("mem0-dump.json", "w") as f:
    import json
    json.dump(all_records, f, indent=2)
```

### 3. Import into Mnemo

```ts
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';
import { readFileSync } from 'node:fs';

const records: Array<{
  id: string;
  memory: string;
  user_id?: string;
  agent_id?: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
}> = JSON.parse(readFileSync('mem0-dump.json', 'utf-8'));

const memory = await Mnemo.open('./imported-from-mem0.mnemo', {
  agent: 'mem0-import',
  embeddings: new OllamaAdapter(),
});

// Batch inside a single transaction for performance — see Performance docs.
for (const r of records) {
  await memory.remember({
    content: r.memory,
    actor: r.user_id ?? null,
    agent: r.agent_id ?? 'mem0-import',
    occurredAt: r.created_at ?? new Date(),
    metadata: r.metadata,
    source: `mem0:${r.id}`,   // keep the mem0 id for forensics
  });
}

await memory.close();
console.log(`Imported ${records.length} memories`);
```

### 4. Migrate code paths

```diff
- from mem0 import Memory
- m = Memory()
- m.add("Greg prefers espresso", user_id="greg")
+ import { Mnemo } from '@giid/lain-mnemo-client';
+ const memory = await Mnemo.open('./greg.mnemo', { agent: 'app' });
+ await memory.remember({ content: 'Greg prefers espresso', actor: 'greg' });
```

```diff
- results = m.search("coffee preferences", user_id="greg", limit=5)
+ const results = await memory.recall('coffee preferences', {
+   filter: { actor: 'greg' }, limit: 5,
+ });
```

### 5. What you gain

- **Provenance**: every fact has a `provenance` chain. mem0 stores
  history but not who-did-what-when.
- **Auditable Inspector**: 7 read-only screens. mem0 has a dashboard,
  but Mnemo's runs locally with zero cloud calls.
- **Contradictions** as first-class records. mem0 silently overwrites.
- **File portability**: `git add greg.mnemo` works.

### 6. What you give up (for now)

- mem0's automatic LLM-based extraction is more aggressive — Mnemo's
  `extract` is opt-in per `remember()` call. A `lain-agent` extractor
  pass will land in a future version.
- mem0 ships managed cloud storage. Mnemo is intentionally local-only.

## See also

- [Core Concepts](../core-concepts.md)
- [API Reference](../reference/api.md)
- [Performance Benchmarks](../performance-benchmarks.md) — for batch
  import tuning.

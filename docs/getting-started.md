# Getting Started with Mnemo

> A 5-minute walkthrough from `npm install` to a working agent memory.

---

## What is Mnemo?

Mnemo is **the AI memory you actually own** — a memory layer for AI agents
stored as a single SQLite file (`.mnemo`) you can open in DB Browser, version
in git, encrypt with `age`/`gpg`, and transport on a USB stick.

It is the first published module of the
[`@giid/lain-*`](https://mnemo.giid.fr) ecosystem — GIID's stack for
**L**ocal **A**I **N**ative systems.

## Install

```bash
# Install the CLI globally for one-off exploration
npm install -g mnemo

# Or add the SDK to your project for programmatic use
pnpm add @giid/lain-mnemo-client @giid/lain-mnemo-embeddings
# Plus the SQLite backend for Node:
pnpm add better-sqlite3
```

You will also want an embeddings backend. The default — and the only one we
recommend for production-grade semantic search — is **Ollama** running
locally:

```bash
# Install Ollama (https://ollama.com), then pull the default model
ollama pull nomic-embed-text
ollama serve
```

If you don't want Ollama for tests, every Mnemo API accepts a
`MockAdapter` that produces deterministic synthetic vectors offline.

## 1 — Create your first memory file

```bash
mnemo init ./greg.mnemo --agent=claude-code
```

This creates a fresh `.mnemo` file in the canonical schema, seeded with the
default model (`nomic-embed-text`, 768 dimensions) and the **Lain magic
header** (`lain_family = '@giid/lain-mnemo'`).

Inspect it:

```bash
mnemo show ./greg.mnemo
```

You'll see counts (all zero), the meta block, and a link back to the CLI.

## 2 — Programmatic use

```typescript
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';

const memory = await Mnemo.open('./greg.mnemo', {
  agent: 'claude-code',
  embeddings: new OllamaAdapter(),
});

// Write
await memory.remember({
  content: 'Greg mentioned he prefers espresso to filter coffee',
  actor: 'Greg',
  extract: {
    entity: 'Greg',
    entityKind: 'person',
    predicate: 'prefers',
    value: 'espresso',
  },
});

// Read — semantic search
const results = await memory.recall("Greg's coffee preferences", { limit: 5 });
for (const r of results) {
  if (r.kind === 'episode') {
    console.log(r.similarity.toFixed(2), r.episode.content);
  }
}

// Read — structured access
const greg = memory.entity('Greg', 'person');
console.log(greg.facts()); // → [{ predicate: 'prefers', value: 'espresso', ... }]

await memory.close();
```

## 3 — Explore visually

```bash
mnemo inspect ./greg.mnemo
# → opens http://localhost:7777
```

The local read-only Inspector ships seven screens: Dashboard, Entities,
Episodes, Facts, Contradictions, Audit Trail, and an SQL Console with
schema-aware autocompletion (read-only by default).

## 4 — Audit

Every fact carries a full provenance chain. Pick any fact UUID from the
Facts screen and:

```bash
mnemo audit ./greg.mnemo <fact-uuid>
```

You'll see who created the fact, every time it was reinforced, by which
agent, and which episode triggered each change. **No silent mutations.**

## 5 — Backup, share, version

A `.mnemo` is a standard SQLite file — every tool in the ecosystem just
works:

```bash
# Open in DB Browser for SQLite
DB\ Browser\ for\ SQLite ./greg.mnemo

# Version in git
git add ./greg.mnemo && git commit

# Encrypt with age
age -e -i key.txt ./greg.mnemo -o greg.mnemo.age

# Sync via Syncthing / Dropbox / iCloud
```

## Where to go next

- **[Core Concepts](./core-concepts.md)** — episodes vs facts vs entities;
  the layered memory model.
- **[CLI Reference](./reference/cli.md)** — every command, every flag.
- **[API Reference](./reference/api.md)** — the `Mnemo` class, the
  `EmbeddingAdapter` interface.
- **[Schema Reference](./reference/schema.md)** — the canonical SQL,
  commented.
- **[Recipes](./recipes/)** — integrating Ollama, Claude Code, OpenClaw,
  n8n, …
- **[Migration Guide](./migration/)** — from mem0, LangChain Memory.
- **[Performance Benchmarks](./performance-benchmarks.md)** — what to
  expect at 1k / 10k / 100k / 1M episodes.

## License & ecosystem

- Core (`@giid/lain-mnemo`): **AGPL-3.0** — hosted forks must stay open.
- Client SDK, embeddings, CLI, Inspector: **MIT** — embed anywhere.

Mnemo is the **first published module** of the
[`@giid/lain-*`](https://mnemo.giid.fr) ecosystem — *Local AI Native*.
See **[About Lain](./about-lain.md)** for what's coming next.

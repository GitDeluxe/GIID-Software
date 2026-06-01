# Mnemo

> **The AI memory you actually own.**

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL_3.0-blue.svg)](./LICENSE)
[![Client SDK: MIT](https://img.shields.io/badge/Client%20SDK-MIT-green.svg)](./LICENSE-MIT)
[![Status](https://img.shields.io/badge/status-v0.1%20feature--complete-yellow.svg)](./docs/CDC.md)
[![Tests](https://img.shields.io/badge/tests-passing-success.svg)](#testing)
[![Lain family](https://img.shields.io/badge/%40giid%2Flain-mnemo-9b59b6.svg)](https://mnemo.giid.fr)

Mnemo is a memory layer for AI agents stored as a **single SQLite file you
own**. It combines structured SQL (entities, episodes, facts, provenance,
contradictions) with semantic vector search, in a portable `.mnemo` file you
can open in DB Browser, version in git, encrypt with `age`/`gpg`, and carry
on a USB stick.

It is the **first published module** of the [`@giid/lain-*` ecosystem](https://mnemo.giid.fr)
— GIID's stack for **L**ocal **AI** **N**ative systems.

---

## Why Mnemo exists

Most existing memory systems for AI are **either cloud-locked, volatile,
purely vectorial, or non-auditable**. None treats an agent's memory as **a
file the user actually owns** — versionable, encryptable, transportable,
inspectable.

Mnemo fills this gap by combining three properties that have never been
brought together:

1. **Memory-as-a-File** — memory is a standard SQLite file. Open it
   anywhere.
2. **Hybrid SQL + vectors** — structured relations *and* semantic search in
   the same database, with the `cosine_sim` function registered at the SQL
   layer.
3. **Auditable provenance** — every memory carries a provenance trail, a
   confidence score, and a revision history. You can audit *why* the AI
   believes something and correct it.

---

## What ships in v0.1

The CDC's 8-week roadmap is **feature-complete** for the engine, client SDK,
embeddings adapters, CLI, and Inspector. Only the launch logistics (Astro
site deployment, demo video, npm publish) remain.

| Sprint (CDC §7) | Status | What landed |
|---|---|---|
| Week 1-2 — Foundations | ✅ | Monorepo, schema, magic-header, multi-runtime |
| Week 3-4 — Embeddings + Recall | ✅ | Ollama / Mock adapters, `cosine_sim`, `remember`/`recall` |
| Week 5 — CLI | ✅ | 11 commands: `init`, `show`, `verify`, `recall`, `facts`, `audit`, `export`, `stats`, `migrate`, `inspect`, `contradict` |
| Week 6-7 — Inspector | ✅ | React 19 + Vite + 7 read-only screens, embedded HTTP server in CLI |
| Week 8 — Launch | 🔜 | Astro site, playground, vidéo, npm publish |

| API surface (CDC §4) | Coverage |
|---|---|
| `Mnemo.open` / `import` / `close` / `describe` / `export` | ✅ |
| `remember` (with `extract`) / `recall` (episodes + facts) / `sql` tag | ✅ |
| `entity()` / `fact()` / `EntityHandle` / `FactHandle.history` | ✅ |
| `contradict` / `forget` / `retire` / `purge` | ✅ |
| `fork` / `merge` | 🔜 v1.5 (explicit in CDC) |

| Tests | Count | Notes |
|---|---|---|
| Unit + integration | 113+ | core, client, embeddings, CLI E2E |
| Property-based (fast-check) | 5 | schema invariants |
| Performance (bench) | 1k + 10k + 100k | recall p95 well under CDC targets |

---

## Quickstart (5 minutes)

```bash
# Install the CLI globally
npm install -g mnemo

# Bootstrap a memory file
mnemo init ./my-agent.mnemo --agent=my-agent --embeddings=ollama

# Inspect it
mnemo show ./my-agent.mnemo
# → 0 episodes / 0 entities / 0 facts / schema v1.0 / lain-family
```

Or programmatically:

```typescript
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';

const memory = await Mnemo.open('./my-agent.mnemo', {
  agent: 'my-agent',
  embeddings: new OllamaAdapter(),  // local, no API key required
});

await memory.remember({
  content: 'User prefers dark mode',
  actor: 'user',
  extract: { entity: 'user', predicate: 'prefers', value: 'dark mode' },
});

const results = await memory.recall('what does the user prefer?', {
  limit: 10,
  threshold: 0.7,
});

await memory.close();
```

See [docs/getting-started.md](./docs/getting-started.md) for a full
walkthrough, or jump to [docs/](./docs/) for the complete documentation
set (API, CLI, Schema, Recipes, Migration).

---

## Packages

This is a [pnpm](https://pnpm.io) monorepo orchestrated by [turbo](https://turbo.build).

| Package | Description | License |
|---------|-------------|---------|
| [`@giid/lain-mnemo`](./packages/core) | SQLite + vectors + provenance engine | **AGPL-3.0** |
| [`@giid/lain-mnemo-client`](./packages/client) | Fluent SDK — public API surface | MIT |
| [`@giid/lain-mnemo-embeddings`](./packages/embeddings) | Ollama / Mock adapters (OpenAI v0.3) | MIT |
| [`mnemo`](./packages/cli) | 11-command CLI binary | MIT |
| [`@giid/lain-mnemo-inspector`](./packages/inspector) | React 19 + Vite local web UI | MIT |

The **core is AGPL** so hosted forks must stay open. The **client SDK,
embeddings adapters, CLI, and inspector are MIT** so anyone can embed
them in proprietary applications without legal friction. The licensing
boundary always sits at the package boundary, never inside one.

---

## The Lain ecosystem

Mnemo is the first published module of **`@giid/lain-*`** — GIID's stack
for **L**ocal **A**I **N**ative systems. Every Lain module stores its
data in files the user owns, works offline by default, and interoperates
with the others through explicit conventions (no hidden magic).

```
@giid/lain-mnemo   ← memory       (this repo — v0.1 shipping)
@giid/lain-bus     ← events       (future)
@giid/lain-agent   ← orchestration (future)
@giid/lain-vault   ← secrets      (future)
@giid/lain-forge   ← tools        (future)
```

> *"Lain is GIID's stack for Local AI Native systems. Mnemo is its
> memory layer — a file you own, not a service you rent."*

See [docs/about-lain.md](./docs/about-lain.md) for the family-wide
conventions Mnemo establishes.

---

## Development

```bash
pnpm install            # install all workspace deps
pnpm dev                # all packages in watch mode
pnpm test               # full test matrix (core + client + embeddings + CLI E2E + bench)
pnpm bench              # standard bench (1k + 10k)
pnpm bench:full         # adds 100k (slow, gated)
pnpm check              # Biome lint + format check
pnpm fix                # Biome auto-fix
pnpm build              # build all packages
pnpm typecheck          # tsc --noEmit across the workspace
```

Run a single package's tests:

```bash
pnpm --filter @giid/lain-mnemo test
```

Smoke-test the CLI binary:

```bash
pnpm --filter mnemo build
node packages/cli/dist/index.js --help
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow, and
[CLAUDE.md](./CLAUDE.md) for operational guidance when collaborating
with Claude Code on this repo.

---

## Compatibility

Mnemo runs on:

- **Node.js** 20+ and 22+ (via `better-sqlite3`)
- **Bun** latest (via `better-sqlite3`)
- **Browser** (via `sql.js`, WASM)
- **Deno**, **Electron**, **Tauri** (via the browser bundle)

A single source builds for all of them. Runtime is detected
automatically via `package.json` `exports` map (see
[ADR-0002](./docs/ADR/0002-multi-runtime-strategy.md)).

---

## Documentation

The full docs set lives under [`docs/`](./docs/):

- **[Getting Started](./docs/getting-started.md)**
- **[Core Concepts](./docs/core-concepts.md)** — the 5-layer memory model
- **[CLI Reference](./docs/reference/cli.md)** — every command, every flag
- **[API Reference](./docs/reference/api.md)** — the `Mnemo` class
- **[Schema Reference](./docs/reference/schema.md)** — the canonical SQL
- **[Inspector Guide](./docs/inspector-guide.md)** — the 7 screens
- **[Performance Benchmarks](./docs/performance-benchmarks.md)**
- **[Glossary (FR)](./docs/glossaire.md)**
- **Recipes**: [Ollama](./docs/recipes/integrating-ollama.md),
  [Claude Code](./docs/recipes/integrating-claude-code.md),
  [OpenClaw](./docs/recipes/integrating-openclaw.md)
- **Migration**: [from mem0](./docs/migration/from-mem0.md),
  [from LangChain Memory](./docs/migration/from-langchain-memory.md)
- **[CDC](./docs/CDC.md)** — full specification (in French)
- **[ADRs](./docs/ADR/)** — architecture decision records (6 so far)

---

## Security

- Read [SECURITY.md](./SECURITY.md) for the disclosure policy
  (security@giid.fr).
- The `mnemo` CLI's `inspect` mode is **read-only by default**. Writes
  through the SQL Console are rejected at the API layer.
- Embeddings stay local unless you explicitly configure a cloud
  adapter.
- All user-facing SQL goes through prepared statements (incl. the
  `memory.sql` tagged template — SQL injection is structurally
  impossible).
- No `eval`, no `Function` constructor — see
  [CLAUDE.md §9](./CLAUDE.md).

---

## License

- Core (`@giid/lain-mnemo`): [AGPL-3.0-or-later](./LICENSE)
- Client SDK, embeddings, CLI, inspector: [MIT](./LICENSE-MIT)

Maintained by [Grégory Lucry](https://giid.fr) / GIID — Paris, France.

---

*Mnemo — la mémoire que tu possèdes vraiment.*
*First module of the `@giid/lain-*` ecosystem — Local AI Native.*

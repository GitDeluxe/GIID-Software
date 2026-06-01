# Mnemo Documentation

> Source of truth for everything Mnemo. This directory ships as markdown
> today; an Astro Starlight site at https://mnemo.giid.fr will render
> the same content for v1.0 launch.

## Start here

- **[Getting Started](./getting-started.md)** — install, init, first
  `remember` / `recall`, audit.
- **[Core Concepts](./core-concepts.md)** — the 5-layer memory model:
  entities, episodes, facts, provenance, contradictions, mnemo_meta.
- **[About Lain](./about-lain.md)** — why Mnemo is the first module of
  `@giid/lain-*`, and what's coming next.

## Reference

- **[CLI Reference](./reference/cli.md)** — every `mnemo` command,
  every flag.
- **[API Reference](./reference/api.md)** — the `Mnemo` class, the
  `EmbeddingAdapter` interface, every typed error.
- **[Schema Reference](./reference/schema.md)** — the canonical SQL,
  commented.
- **[Inspector Guide](./inspector-guide.md)** — the seven read-only
  screens.
- **[Performance Benchmarks](./performance-benchmarks.md)** — what to
  expect at 1k / 10k / 100k episodes.
- **[Glossary](./glossaire.md)** — vocabulary, in French.

## Recipes

- **[Integrating Ollama](./recipes/integrating-ollama.md)** — the
  default backend.
- **[Integrating Claude Code](./recipes/integrating-claude-code.md)** —
  persistent memory across sessions.
- **[Integrating OpenClaw](./recipes/integrating-openclaw.md)** —
  memory provider for the local agent runtime.

## Migration

- **[From mem0](./migration/from-mem0.md)**.
- **[From LangChain Memory](./migration/from-langchain-memory.md)**.

## Architecture Decision Records

The [`ADR/`](./ADR/) directory tracks every non-trivial design choice:

- [ADR-0001](./ADR/0001-monorepo-structure.md) — Monorepo layout.
- [ADR-0002](./ADR/0002-multi-runtime-strategy.md) — better-sqlite3 +
  sql.js.
- [ADR-0003](./ADR/0003-schema-versioning.md) — Schema versioning.
- [ADR-0004](./ADR/0004-embeddings-storage-format.md) — `Float32Array`
  BLOB.
- [ADR-0005](./ADR/0005-contradiction-model.md) — Contradiction model.
- [ADR-0006](./ADR/0006-purge-and-provenance-preservation.md) — `purge`
  semantics.

## Long-form specification

- **[CDC.md](./CDC.md)** — the full Cahier des charges (in French).
  The source of truth for scope, milestones, anti-objectives.

## Conventions

- Code, doc, commits: English. The CDC and the glossary are in French
  (audience: GIID core team + francophone contributors).
- Markdown only — no JSX, no MDX, no JS in docs. Astro Starlight will
  render them as-is.
- Every doc page that talks about an API has a code example.
- ADRs are dated, immutable once accepted; supersede via a new ADR.

## Contributing to docs

Same workflow as code:

```bash
# Edit a markdown file
$EDITOR docs/getting-started.md

# Verify links + lint
pnpm check

# Commit with the `docs(scope):` convention
git commit -m "docs(getting-started): mention Bun runtime"
```

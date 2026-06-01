# ADR-0001: Monorepo layout and package boundaries

**Date**: 2026-05-23
**Status**: Accepted
**Impact Lain**: Famille
**Deciders**: Grégory Lucry

## Context

Mnemo ships five distinct npm artefacts that share a schema, types and
benchmarks. We need a structure that:

- keeps the **AGPL core isolated** from MIT consumers so the licence boundary is
  trivially auditable;
- lets the **CLI bundle the inspector UI** without pulling react into the core;
- supports **incremental builds** so a one-line change in the CLI does not
  rebuild every adapter;
- mirrors the layout that **future `@giid/lain-*` modules** will reuse, so an
  engineer who knows Mnemo's repo knows lain-bus's repo on day one.

## Decision

We adopt a **pnpm + turbo monorepo** with this top-level layout:

```
mnemo/
├── packages/
│   ├── core/        @giid/lain-mnemo            AGPL-3.0
│   ├── client/      @giid/lain-mnemo-client     MIT
│   ├── embeddings/  @giid/lain-mnemo-embeddings MIT
│   ├── cli/         mnemo                        MIT
│   └── inspector/   @giid/lain-mnemo-inspector  MIT
├── apps/
│   ├── docs/        Astro Starlight (mnemo.giid.fr)
│   └── playground/  Vite + sql.js demo
└── docs/            CDC, ADRs, benchmarks
```

The licence split lives at the **package** boundary, never inside a package.

Every future `@giid/lain-*` module that grows beyond one package adopts the
**same layout** (`packages/core` AGPL, satellites MIT, `apps/docs` and
`apps/playground`, `docs/ADR/`).

## Alternatives considered

- **Single package, conditional exports.** Rejected — the licence boundary
  would be invisible to tooling; downstream legal review of an MIT consumer
  would have to read source comments to see what falls under AGPL.
- **Polyrepo, one repo per package.** Rejected — schema changes would require
  five coordinated PRs and version pinning gymnastics; cross-package
  benchmarking would be impractical.
- **nx instead of turbo.** Rejected — turbo's smaller surface fits our six
  build targets, and pnpm + turbo is the most common stack in our target
  audience's repos, lowering the contributor learning curve.
- **bun workspaces.** Rejected for the workspace manager (we still test against
  Bun as a runtime) — Windows support and ecosystem tool integration with Bun
  workspaces are still uneven in 2026.

## Consequences

**Becomes easier**:

- Shared types via internal `workspace:*` deps with zero publishing latency.
- Single CI run validates the whole graph.
- Onboarding a new Lain module is a `cp -r` away from a known-good template.

**Becomes harder**:

- The CI cache surface grows with the package count; we mitigate with turbo's
  remote cache once it becomes worth the operational overhead.
- Coordinating Changesets across linked packages adds a small ceremony per
  release — acceptable trade for atomic family bumps.

**New obligations**:

- Any new `packages/<name>/` must declare its licence in `package.json` AND in
  the top-level `LICENSE` / `LICENSE-MIT` `SCOPE` sections.
- Any new Lain module must consume this ADR before diverging from the layout;
  divergences require a new family-impact ADR in that module's own repo.

## References

- [`docs/CDC.md`](../CDC.md) §2 — Architecture globale.
- [Turborepo handbook](https://turbo.build/repo/docs/handbook).
- [pnpm workspaces](https://pnpm.io/workspaces).

# Architecture Decision Records

This directory tracks non-trivial design decisions for Mnemo. Each ADR is a
small, dated markdown file. The format is loosely inspired by
[Michael Nygard's template](https://github.com/joelparkerhenderson/architecture-decision-record/blob/main/locales/en/templates/decision-record-template-by-michael-nygard/index.md),
adapted with a **Lain impact** field that flags decisions which set conventions
for every future `@giid/lain-*` module.

## Index

| ID | Title | Status | Impact Lain |
|----|-------|--------|-------------|
| [ADR-0001](./0001-monorepo-structure.md) | Monorepo layout and package boundaries | Accepted | Famille |
| [ADR-0002](./0002-multi-runtime-strategy.md) | Multi-runtime strategy: better-sqlite3 + sql.js | Accepted | Local |
| [ADR-0003](./0003-schema-versioning.md) | Schema versioning policy | Accepted | Famille |
| [ADR-0004](./0004-embeddings-storage-format.md) | Embeddings storage as Float32Array BLOB | Accepted | Local |
| [ADR-0005](./0005-contradiction-model.md) | Contradiction model — resolution side-effects | Accepted | Local |
| [ADR-0006](./0006-purge-and-provenance-preservation.md) | `purge` semantics — hard delete vs. provenance preservation | Accepted (v1.1 follow-up) | Famille |

## Template

```markdown
# ADR-NNNN: Title

**Date**: YYYY-MM-DD
**Status**: Proposed | Accepted | Deprecated | Superseded by ADR-XXXX
**Impact Lain**: Local | Famille
**Deciders**: name(s)

## Context
What problem are we solving? What constraints apply?

## Decision
What did we decide, in one or two sentences?

## Alternatives considered
List with one-line rationale per option.

## Consequences
What becomes easier? What becomes harder? What new obligations?

## References
Links to issues, PRs, prior art.
```

## Process

- New ADRs start in status **Proposed** on a feature branch.
- Anyone may comment on the PR; one approval is sufficient for **Local**
  decisions, **explicit sign-off from Grégory** is required for **Famille**
  decisions.
- Once merged, status becomes **Accepted** and the file is immutable; if the
  decision is later revisited, add a new ADR that supersedes it and update the
  old one's status to **Superseded by ADR-XXXX**.

# ADR-0005: Contradiction model

**Date**: 2026-05-23
**Status**: Accepted
**Impact Lain**: Local
**Deciders**: Grégory Lucry

## Context

Two facts about the same entity can be **mutually incompatible**:
`Greg lives_in Paris` vs `Greg lives_in Saint-Maurice`. Mnemo's job is not
to silently overwrite one with the other (that erases history), but to
**record the conflict, mark a resolution, and preserve both rows for
audit**.

The CDC §3 includes a `contradictions` table and an enum of
resolutions (`a_wins | b_wins | both_valid | unresolved`), but does not
specify the side-effects of each.

## Decision

Recording a contradiction inserts a row into `contradictions` and applies
the following side-effects based on `resolution`:

| Resolution     | Status of losing fact      | Status of winning fact | Provenance row written        |
|----------------|-----------------------------|------------------------|-------------------------------|
| `a_wins`       | B → `contradicted`          | A unchanged            | `contradict` on B             |
| `b_wins`       | A → `contradicted`          | B unchanged            | `contradict` on A             |
| `both_valid`   | A unchanged                 | B unchanged            | (none — silent record)        |
| `unresolved`   | A unchanged                 | B unchanged            | (none — flagged for review)   |

The losing fact is **not deleted**. It stays in the database with status
`contradicted` so:

1. The audit chain remains intact.
2. Recall queries that opt-in to `status: 'contradicted'` can surface it.
3. If a future fact reverses the resolution, the old loser can be
   reactivated by upserting it again.

Self-contradictions (`factA === factB`) are rejected at the SDK boundary
with `MnemoError('INVALID_ARGUMENT')`.

The Inspector's **Contradictions** screen lists all rows, optionally
filtered to `unresolved` ones, so a human can resolve them later.

**Detection** (auto-flagging facts that look contradictory) is **not**
part of v1.0 — it requires either an LLM extractor or a domain-specific
predicate-conflict table. Both are deferred to v1.1+.

## Alternatives considered

- **Delete the losing fact on resolution.** Rejected — destroys audit trail
  and prevents reversal. Conflicts with Mnemo's "auditable" principle (§1).
- **Mark contradictions as facts themselves** (meta-facts). Rejected —
  adds a layer of indirection without a clear win, and complicates recall.
- **Skip the `contradictions` table; just bump the loser's revision.**
  Rejected — losing fact and reason live in different rows, harder to
  query together.

## Consequences

**Becomes easier**:

- Reversible decisions. A contradiction marked `a_wins` today can be
  flipped tomorrow by upserting B and recording the inverse.
- Inspector audit timeline is straightforward: every fact mutation has
  exactly one provenance row.

**Becomes harder**:

- Recall callers must remember to filter by `status: 'active'` (which is
  the default — but the default could trip up a caller who passes
  `status: '*'` and gets contradicted facts unexpectedly).
- Reinforce semantics on a `contradicted` fact: currently the insertFact
  reinforce path only triggers when the existing fact is `'active'`. A
  duplicate insert of a contradicted triplet creates a **new** row. This
  is intentional but worth documenting in the user-facing API reference.

**New obligations**:

- Every future `@giid/lain-*` module that adopts a contradiction model
  MUST follow this resolution enum and side-effect table to keep
  Inspector/CLI tooling consistent across modules.
- `mnemo verify` checks that every contradicted fact has at least one
  provenance row of operation `contradict` (added in ADR-0005's
  implementation, enforced by `verify --json`).

## References

- [CDC §3, §4](../CDC.md).
- Implementation: `packages/core/src/contradictions.ts`,
  `packages/client/src/index.ts` (Mnemo.contradict),
  `packages/cli/src/commands/contradict.ts`.

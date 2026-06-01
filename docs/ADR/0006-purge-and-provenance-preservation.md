# ADR-0006: `purge` semantics — hard delete vs. provenance preservation

**Date**: 2026-05-23
**Status**: Accepted (with planned MINOR follow-up)
**Impact Lain**: Famille
**Deciders**: Grégory Lucry

## Context

The CDC §4 sketches the user-facing surface as:

```ts
await memory.forget(factUuid, { reason: 'user-requested' });   // soft delete
await memory.purge(factUuid);                                   // hard delete + provenance trail conservée
```

The two operations have very different intents:

- **`forget`** — user-visible erasure. Flip `facts.status = 'forgotten'`,
  log a `forget` provenance row. The fact row stays; future audits can
  see "this was forgotten by Greg on 2026-05-15 because <reason>".

- **`purge`** — true erasure. Used for accidental writes of sensitive
  data, GDPR right-to-be-forgotten requests, test cleanup. Must remove
  the row.

The CDC's wording **"hard delete + provenance trail conservée"** is
internally contradictory under the v1.0 schema:

```sql
CREATE TABLE provenance (
  ...
  fact_id  INTEGER NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
  ...
);
```

`NOT NULL` + `ON DELETE CASCADE` means deleting the fact must cascade-
delete its provenance. We can't keep orphan provenance with the current
schema.

## Decision

For **v1.0.x**, `purge` performs a true cascade hard-delete:

- `DELETE FROM facts WHERE id = ?` triggers the FK cascade.
- The fact's `provenance` rows are also deleted.
- The user-facing message and docs are honest about this: "purge is
  irreversible and **does not** preserve provenance in v1.0.x".

For **v1.1.0** we plan a MINOR schema bump that makes provenance
orphan-friendly:

1. Drop `NOT NULL` on `provenance.fact_id`.
2. Drop `ON DELETE CASCADE`; replace with `ON DELETE SET NULL`.
3. Add a new column `provenance.purged_fact_uuid TEXT` populated by a
   trigger on `facts` DELETE so the purged UUID survives even though the
   row is gone.
4. Update `purgeFact()` to write a "tombstone" provenance row with
   `operation = 'purge'` **before** the delete, so the audit log
   captures the act of purging.

That migration is non-trivial (it changes the meaning of `fact_id NULL`
in provenance reads) — which is why it's a MINOR bump, not a PATCH. It
ships in v0.3 / v1.1 alongside the other consolidation features.

## Alternatives considered

- **Soft-only purge** (just flip status to `'purged'`). Rejected — that's
  what `forget` already does. Users who reach for `purge` need the row
  gone, not relabeled.
- **Separate `purged_provenance` table** that the purge trigger writes
  to. Rejected — adds a second source of truth for "things that
  happened", complicates Inspector queries.
- **Block purge entirely until v1.1.** Rejected — purge has legitimate
  use cases today (GDPR, test cleanup) and "you can't delete this row"
  is a worse user experience than "you can but provenance goes with it".

## Consequences

**Becomes easier (v1.0.x)**:

- `purge` is one DELETE under the hood. Fast, simple, no edge cases.
- The implementation is auditable in seconds.

**Becomes harder (v1.0.x)**:

- Users may purge by accident and lose history with no recovery. We
  mitigate via:
  - Documentation flagging `purge` as irreversible in every surface
    (TSDoc, glossary, recipes, README).
  - The Inspector does **not** expose a purge button in v1.0
    (read-only).
  - The CLI does **not** expose `mnemo purge` in v1.0; users who really
    need it can call `memory.purge()` from a script.

**New obligations**:

- The v1.1 migration script (`packages/core/src/migrations/0001-purge-friendly-provenance.sql`) must be designed so that purge happening
  AFTER the migration writes a tombstone, but purges that happened BEFORE
  the migration are forever-lost (acceptable — they happened under the
  v1.0 contract).
- Every future Lain module that exposes a "purge" verb MUST follow the
  same naming + semantics: `purge` = hard delete, `forget` = soft delete,
  documented identically. This is the **family convention** binding part
  of this ADR.

## References

- [CDC §4](../CDC.md).
- Implementation: `packages/core/src/facts.ts` `purgeFact()`,
  `packages/client/src/index.ts` `Mnemo.purge()`.
- v1.1 migration tracked in: `packages/core/src/migrations/`
  (placeholder file landing alongside the next MINOR bump).

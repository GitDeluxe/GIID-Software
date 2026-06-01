# ADR-0003: Schema versioning policy

**Date**: 2026-05-23
**Status**: Accepted
**Impact Lain**: Famille
**Deciders**: Grégory Lucry

## Context

A `.mnemo` file is the source of truth. Users keep them for years, in git, on
USB sticks, in encrypted backups. We will inevitably need to evolve the schema
— but a v1.5 SDK opening a v1.0 file (or vice versa) must behave predictably.

The same problem applies to every future `@giid/lain-*` module that stores
durable data in a file (lain-vault, lain-bus, …).

## Decision

We adopt **semver-aligned schema versions** stored in `<module>_meta` and a
unified compatibility policy:

| Bump          | Triggers                                            | SDK behaviour on mismatch                      |
|---------------|-----------------------------------------------------|------------------------------------------------|
| **PATCH**     | New indexes, new views, comment edits                | SDK opens the file without complaint.          |
| **MINOR**     | New optional columns, new tables, new triggers       | SDK opens the file read/write; legacy fields stay populated. |
| **MAJOR**     | Renamed/removed columns, type changes, semantic changes | SDK refuses to open; user must run `mnemo migrate`. |

The version is stored as `mnemo_meta.schema_version = 'MAJOR.MINOR.PATCH'`.

The SDK exposes a `SCHEMA_VERSION` constant. On open, it compares:

- **Major mismatch** → throws `MnemoError('SCHEMA_MISMATCH')` with a message
  pointing at `mnemo migrate`.
- **Minor file > SDK** → throws — opening a newer file with an older SDK is
  refused because unknown columns may carry invariants the SDK can't honour.
- **Minor file < SDK** → opens; missing columns are read as `NULL`; writes use
  the SDK's current schema (an upgrade is triggered if `mnemo migrate` ran).
- **Patch differences** → tolerated silently.

Migrations live at `packages/core/src/migrations/NNNN-<description>.sql`,
indexed by an integer, applied in order. Each migration's last statement bumps
`mnemo_meta.schema_version`.

The `lain_family` value in `mnemo_meta` (e.g. `@giid/lain-mnemo`) is the
"magic header" — if the file's family does not match the SDK's family, the SDK
throws `MnemoError('LAIN_FAMILY_MISMATCH')` before any other validation. This
gives users a clear error when they accidentally open a `lain-vault` file with
the Mnemo CLI.

**Family-wide convention**: every Lain module uses the same scheme:

- A `<module>_meta` table with at least `schema_version` and `lain_family`.
- Semver semantics identical to above.
- Migrations in `src/migrations/`, integer-prefixed.

## Alternatives considered

- **Integer-only schema versions.** Rejected — loses the patch/minor/major
  signal that consumers already know how to read.
- **Forward-compatible reads (open any newer file, silently drop unknown
  columns).** Rejected — risk of silent data loss; explicit migration is
  safer.
- **No magic header check.** Rejected — opening a foreign SQLite file as if it
  were a `.mnemo` is a recipe for hard-to-debug errors.

## Consequences

**Becomes easier**:

- Users have a clear mental model: "patch is silent, minor is one-way, major
  needs migration".
- Family-wide consistency means a single doc page covers schema evolution for
  every Lain module.

**Becomes harder**:

- Every PR that touches `schema.sql` must include a migration file (enforced
  by a CI lint).
- Major bumps are expensive and must be batched — we publish a v2.0 cluster of
  changes, not a v2.0 sneaking in alone.

**New obligations**:

- `mnemo verify` must validate that `schema_version` parses, `lain_family`
  matches, and migrations are linearly applicable.
- Every Lain module's CONTRIBUTING.md must restate this policy verbatim or
  link here.

## References

- [`docs/CDC.md`](../CDC.md) §3 — Schéma SQL canonique.
- [Semver 2.0](https://semver.org/spec/v2.0.0.html).

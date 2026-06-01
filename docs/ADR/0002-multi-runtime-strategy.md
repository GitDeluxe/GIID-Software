# ADR-0002: Multi-runtime strategy — better-sqlite3 in Node, sql.js in browser

**Date**: 2026-05-23
**Status**: Accepted
**Impact Lain**: Local
**Deciders**: Grégory Lucry

## Context

Mnemo's promise is "one SDK, four runtimes" (Node, Bun, browser, Electron /
Tauri / Deno via the browser bundle). SQLite has no single bindings library
that is best on every runtime:

| Backend         | Strengths                                       | Weaknesses                                  |
|-----------------|-------------------------------------------------|---------------------------------------------|
| better-sqlite3  | Fastest in Node; sync API; native register fns  | Native build; no browser                    |
| sql.js          | WASM; runs everywhere; no native deps           | Slower; whole DB in RAM; async loader       |
| @libsql/client  | Remote replication; LibSQL features             | Adds a runtime daemon dependency            |
| node:sqlite     | Bundled in Node 22+                              | API still experimental; no fn register      |

The user-facing API must be **identical** across runtimes — same method names,
same return shapes, same error codes.

## Decision

We adopt **two backends, one façade**:

- `packages/core/src/runtime/node.ts` → `better-sqlite3`
- `packages/core/src/runtime/browser.ts` → `sql.js`
- `packages/core/src/runtime/detect.ts` → returns `'node' | 'browser' | 'bun' | 'deno'`
- `packages/core/src/db.ts` → exposes an `MnemoDatabase` interface implemented by both

Selection happens at **package-export resolution time** via the package.json
`exports` map:

```json
{
  "exports": {
    ".": {
      "browser": "./dist/index.browser.js",
      "node":    "./dist/index.node.js",
      "default": "./dist/index.node.js"
    }
  }
}
```

The async loader friction of sql.js bubbles up to `Mnemo.open()` being async
**everywhere** — Node users pay a `Promise.resolve()` overhead but never see a
runtime branch in their own code.

Bun uses the Node entry. Deno and edge runtimes use the browser entry. Both
have been validated in the CI matrix.

## Alternatives considered

- **Single backend (sql.js only).** Rejected — 5–10× slowdown in Node defeats
  our "fast in the user's runtime" promise.
- **Single backend (better-sqlite3 only).** Rejected — no browser story, kills
  the playground and the Inspector's in-memory exploration mode.
- **node:sqlite when on Node 22+, fall back to better-sqlite3.** Rejected for
  v1.0 — the function-registration API we need (`cosine_sim`) is not yet
  stable in node:sqlite. Re-evaluate in 2027.
- **Wrap libsql.** Rejected — adds remote-replication features we explicitly do
  not want at v1.0 (file-first principle), and shifts the dependency surface
  toward a hosted service.

## Consequences

**Becomes easier**:

- Browser playground works with the literal same SDK code as Node.
- Adding a new runtime in the future = one new `runtime/<name>.ts` + one
  `exports` entry, no API surface change.

**Becomes harder**:

- Two implementations of `cosine_sim` to keep in sync (a property test will
  fuzz both against the same input vectors to keep them aligned).
- Two backends to benchmark on every PR; CI time grows.

**New obligations**:

- Every public method MUST be async, even when the underlying backend is sync,
  so the contract is uniform across runtimes.
- The `MnemoDatabase` interface lives in `packages/core/src/db.ts` and is the
  single point any new backend must satisfy.

## References

- [`docs/CDC.md`](../CDC.md) §2 — Stack technique imposé.
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3).
- [sql.js](https://github.com/sql-js/sql.js).

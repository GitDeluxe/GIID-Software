# Memory Inspector Guide

> A local read-only web UI for exploring a `.mnemo` file. Bundled inside
> the `mnemo` CLI; opened via `mnemo inspect <path>`.

```bash
mnemo inspect ./greg.mnemo
# → http://localhost:7777 opens in your browser
```

The Inspector runs a tiny Node HTTP server (zero npm deps beyond what
the CLI already bundles) and serves a React 19 + Vite SPA. **Read-only
by default** — every write endpoint is intentionally absent until a
future `--write` flag explicitly opts in (CDC §9).

## Seven screens

### 1. Dashboard

Counts (entities / episodes / facts / provenance / contradictions),
meta block (schema version, embedding model, dim, Lain family), facts
breakdown by status, top 10 agents by episode count.

### 2. Entities

TanStack-style table of every entity, filterable by `kind`. Click into
the underlying SQL via the SQL Console to see facts attached.

### 3. Episodes

Chronological feed with filters by `actor` and `agent`. Embeddings are
**stripped from the API response** to keep the wire payload small.

### 4. Facts

Predicate / value / confidence / support / status. Filter by entity
name and status. Color-coded status badges (active, contradicted,
retired, forgotten).

### 5. Contradictions

Every recorded contradiction, with resolution badge. Toggle
"unresolved only" to focus on pending review.

### 6. Audit Trail

Every provenance row across the database, filterable by agent and
operation. Shows the linked fact, the underlying episode (when one
triggered the change), and any notes.

### 7. SQL Console

Type any `SELECT` / `WITH` / `PRAGMA` and run it. Writes are rejected
at the API layer (the server checks the SQL's leading keyword). Four
example queries are pre-loaded.

## URL parameters / API

The Inspector exposes a JSON API that you can hit from `curl`, your
own dashboards, or DevTools:

| Endpoint | Returns |
|---|---|
| `GET /api/meta` | The `mnemo_meta` block |
| `GET /api/stats` | Counts + aggregates |
| `GET /api/entities?kind=&limit=&offset=` | Entity rows |
| `GET /api/episodes?actor=&agent=&limit=&offset=` | Episode rows (no embeddings) |
| `GET /api/facts?entity=&predicate=&status=&limit=` | Fact rows |
| `GET /api/facts/:uuid` | Single fact + entity + provenance + history |
| `GET /api/contradictions?unresolved_only=1` | Contradiction rows (with both UUIDs) |
| `GET /api/audit?agent=&operation=&limit=` | Provenance rows joined with facts/entities |
| `POST /api/sql` | `{ sql, params }` → rows (read-only) |

CORS is wide-open (origin `*`) on `127.0.0.1:7777` because by default
the server only binds to loopback. Bind to `0.0.0.0` only behind a
trusted reverse proxy.

## Custom port / host

```bash
mnemo inspect ./greg.mnemo --port 8080 --host 127.0.0.1 --no-open
```

`--no-open` is useful in a tmux session where you don't want a browser
to spawn.

## Roadmap (post-v1.0)

- `--write` flag enabling explicit mutations through a confirmation modal.
- Playwright integration tests.
- Replacement of the Tailwind Play CDN with a proper PostCSS pipeline
  (~30 KB savings on the bundle).
- Monaco editor for the SQL Console (schema-aware autocomplete).
- shadcn/ui component primitives.
- Dark / light theme toggle.

## See also

- [CLI Reference: `mnemo inspect`](./reference/cli.md#mnemo-inspect).
- [ADR-0002](./ADR/0002-multi-runtime-strategy.md) — why the Inspector
  is React + Vite + the in-process backend.

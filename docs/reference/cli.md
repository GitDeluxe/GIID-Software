# `mnemo` — CLI Reference

> Every command, every flag. Generated from `mnemo --help` and the source
> in [`packages/cli/src/commands/`](../../packages/cli/src/commands/).

```
Usage: mnemo [options] [command]

Mnemo — the AI memory you actually own.
Part of the @giid/lain-* ecosystem.
Docs: https://mnemo.giid.fr
```

| Command | Status | Job |
|---|---|---|
| [`init`](#mnemo-init) | ✅ v0.1 | Bootstrap a fresh `.mnemo` file |
| [`show`](#mnemo-show) | ✅ v0.1 | One-screen summary |
| [`verify`](#mnemo-verify) | ✅ v0.1 | Integrity + magic-header check |
| [`recall`](#mnemo-recall) | ✅ v0.1 | Semantic search from the terminal |
| [`facts`](#mnemo-facts) | ✅ v0.1 | List facts, filterable |
| [`audit`](#mnemo-audit) | ✅ v0.1 | Provenance chain of a fact |
| [`export`](#mnemo-export) | ✅ v0.1 | Dump JSON / JSONL |
| [`stats`](#mnemo-stats) | ✅ v0.1 | Rich statistics |
| [`migrate`](#mnemo-migrate) | ✅ v0.1 | Schema migrations runner |
| [`inspect`](#mnemo-inspect) | ✅ v0.1 | Launch the local web Inspector |
| [`contradict`](#mnemo-contradict) | ✅ v0.1 | Record an explicit contradiction |
| `fork` / `merge` | 🔮 v1.5 | Branching memory |

Every command that reads a `.mnemo` file accepts:

- `--embeddings <provider>` — `ollama` (default) or `mock`. `mock` is
  fully offline and deterministic, ideal when the command doesn't need
  semantic search (`show`, `verify`, `stats`, `facts`, `audit`,
  `export`, `migrate`, `contradict`).
- `--agent <name>` — identifier written to provenance rows for any
  write the command performs. Default: `'mnemo-cli'`.

---

## `mnemo init`

```
Usage: mnemo init [options] <path>

Create a new .mnemo file with the canonical schema

Arguments:
  path                       where to create the file (e.g. ./greg.mnemo)

Options:
  --agent <name>             agent identifier written to mnemo_meta (default: "mnemo-cli")
  --embeddings <provider>    embeddings provider: ollama | openai | mock (default: "ollama")
  --model <model>            embedding model name
  --dim <n>                  embedding vector dimension
  --force                    overwrite if the file already exists
```

Example:

```bash
mnemo init ./greg.mnemo --agent=claude-code --embeddings=ollama
mnemo init ./tests.mnemo --embeddings=mock --dim=64 --force
```

---

## `mnemo show`

```
Usage: mnemo show [options] <path>

Print a summary of a .mnemo file (entities, episodes, facts, meta)

Options:
  --json                     emit JSON instead of human-readable output
```

Example output (default format):

```
Mnemo — /home/greg/greg.mnemo

  meta
    schema_version   1.0.0
    lain_family      @giid/lain-mnemo
    embedding_model  nomic-embed-text
    embedding_dim    768
    created_at       2026-05-23T11:34:13.886Z
    mnemo_version    0.1.0

  counts
    entities         12
    episodes         247
    facts            64
    provenance       128
    contradictions   3
```

`--json` shape:

```json
{
  "meta": { ... },
  "counts": { "entities": 12, "episodes": 247, ... }
}
```

---

## `mnemo verify`

```
Usage: mnemo verify [options] <path>

Check a .mnemo file for integrity and schema compliance

Options:
  --json                     emit JSON instead of human-readable output
```

Runs **8 checks**:

1. SQLite `PRAGMA integrity_check`
2. SQLite `PRAGMA foreign_key_check`
3. Every non-null `episodes.embedding` has byte length = `embedding_dim × 4`
4. Same for `facts.value_embedding`
5. `entities.uuid` unique
6. `episodes.uuid` unique
7. `facts.uuid` unique
8. Cross-table UUID disjoint (no entity UUID shared with an episode or fact)
9. Every fact has at least one provenance row (Mnemo's auditability promise)

Exits non-zero if any check fails. `--json` emits `{ ok, checks: [{ name, ok, detail? }] }`.

---

## `mnemo recall`

```
Usage: mnemo recall [options] <path> <query>

Semantic search — find episodes (or facts) similar to a query

Arguments:
  path                       .mnemo file
  query                      natural-language query

Options:
  --limit <n>                maximum results (default: "10")
  --threshold <x>            minimum cosine similarity (default: "0")
  --target <kind>            search target: episodes | facts (default: "episodes")
  --actor <name>             restrict to a given actor
  --agent <name>             restrict to episodes written by this agent
  --entity <name>            restrict to a given entity (facts only)
  --status <status>          fact status filter (facts only) (default: "active")
  --json                     emit a single JSON document
  --jsonl                    emit one JSON line per result
```

Examples:

```bash
mnemo recall ./greg.mnemo "Greg's coffee preferences"
mnemo recall ./greg.mnemo "where does Greg live" --target=facts --threshold=0.6
mnemo recall ./greg.mnemo "any plans" --jsonl | jq 'select(.similarity > 0.7)'
```

---

## `mnemo facts`

```
Usage: mnemo facts [options] <path>

List facts in the file, optionally filtered by entity/predicate/status

Options:
  --entity <name>            restrict to a given entity name
  --predicate <p>            restrict to a given predicate
  --status <status>          fact status: active | retired | forgotten | contradicted | '*' (default: "active")
  --limit <n>                maximum rows (default: "100")
  --json                     emit a single JSON document
  --jsonl                    emit one JSON line per row
```

---

## `mnemo audit`

```
Usage: mnemo audit [options] <path> <fact-uuid>

Show the full provenance chain (who did what when) of a fact

Options:
  --json                     emit JSON instead of pretty output
```

Output renders entity, predicate, value, confidence, support count,
status, first/last seen, and the full provenance chain oldest-first
(`create` → `reinforce*` → optionally `contradict`/`retire`/`forget`).

---

## `mnemo export`

```
Usage: mnemo export [options] <path>

Dump entities/episodes/facts/provenance/contradictions to JSON or JSONL

Options:
  --format <fmt>             output format: json | jsonl (default: "json")
  --out <file>               write to a file instead of stdout
  --tables <list>            comma-separated subset of tables to export (default: all)
```

JSONL prefixes each line with `{ "__table": "...", ... }` so a single
stream can be split by table downstream.

Embeddings are emitted as `{ "__type": "Uint8Array", "base64": "..." }`
markers so a JSONL round-trip preserves them.

---

## `mnemo stats`

```
Usage: mnemo stats [options] <path>

Print rich statistics about a .mnemo file

Options:
  --top-entities <n>         how many top entities to show (default: "5")
  --json                     emit JSON instead of pretty output
```

Includes: file size, meta block, counts, facts-by-status breakdown,
embedding coverage (% of episodes / facts with embeddings), date range,
top agents by episode count, top entities by fact count.

---

## `mnemo migrate`

```
Usage: mnemo migrate [options] <path>

Apply pending schema migrations (v0: no-op, contract is in place)

Options:
  --to <version>             target schema version (default: SDK current)
  --dry-run                  show what would happen without writing
  --json                     emit JSON instead of pretty output
```

In v1.0.x this is a no-op (no migrations exist yet). The contract is in
place so the same command will Just Work when v1.1's migrations land.

---

## `mnemo inspect`

```
Usage: mnemo inspect [options] <path>

Launch the local web Inspector (read-only) on http://localhost:7777

Options:
  --port <n>                 HTTP port (default: "7777")
  --host <h>                 bind host (default: "127.0.0.1")
  --no-open                  don't try to open the browser automatically
```

See [Inspector Guide](./inspector.md) for the seven screens.

---

## `mnemo contradict`

```
Usage: mnemo contradict [options] <path> <factA> <factB>

Record an explicit contradiction between two facts

Options:
  --resolution <r>           how it's resolved: a_wins | b_wins | both_valid | unresolved (default: "unresolved")
  --notes <text>             free-form notes attached to the provenance row
  --agent <name>             identifier of the resolving agent (default: "mnemo-cli")
  --json                     emit JSON instead of pretty output
```

See [ADR-0005](../ADR/0005-contradiction-model.md) for the resolution
semantics.

---

## Exit codes

| Code | Meaning |
|------|---------|
| 0    | Success |
| 1    | Anything else (file not found, invalid args, integrity check failed, contradiction unknown fact, …) |

The CLI never crashes silently; errors always print `mnemo: <message>` to
stderr.

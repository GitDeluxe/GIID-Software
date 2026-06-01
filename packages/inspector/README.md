# @giid/lain-mnemo-inspector

> Local web UI for exploring a `.mnemo` file. Bundled inside the `mnemo` CLI;
> opened via `mnemo inspect <path>`.
>
> Part of the [`@giid/lain-*`](https://mnemo.giid.fr) ecosystem.

## Status

**Scaffold only.** Implementation ships across the Week 6-7 sprint per
[CDC §7](../../docs/CDC.md#7-milestones-8-semaines).

## Planned stack

- React 19
- Vite
- shadcn/ui
- TanStack Table
- Recharts
- Monaco editor (SQL console)

## Planned screens

1. Dashboard — counts, activity timeline, by-agent breakdown.
2. Entities Browser — TanStack Table, filterable, drill-down.
3. Facts Explorer — fact view with full provenance timeline.
4. Episode Stream — chronological feed with inline semantic search.
5. Contradictions — list + resolution UI.
6. SQL Console — Monaco with schema autocomplete (read-only by default).
7. Audit Trail — every mutation, filterable by agent / period.

## License

[MIT](../../LICENSE-MIT).

# Changesets

This folder is configured for [Changesets](https://github.com/changesets/changesets) — Mnemo's
release pipeline.

## Workflow

```bash
pnpm changeset            # describe your change interactively
pnpm changeset version    # consume changesets, bump versions, update CHANGELOG.md
pnpm release              # build + publish via turbo (CI)
```

All five publishable packages are kept on a **linked** version range so the family
ships with a coherent number:

- `@giid/lain-mnemo`
- `@giid/lain-mnemo-client`
- `@giid/lain-mnemo-embeddings`
- `@giid/lain-mnemo-inspector`
- `mnemo` (CLI)

The docs site and the playground are ignored — they ship via Coolify, not npm.

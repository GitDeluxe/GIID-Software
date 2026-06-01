# Contributing to Mnemo

Thanks for considering a contribution. Mnemo is the first published module of
the [`@giid/lain-*`](https://mnemo.giid.fr) ecosystem, so the conventions we lock
in here will propagate to every future Lain module. We err on the side of
careful and reviewed.

---

## TL;DR workflow

```bash
git clone https://github.com/giid-fr/mnemo.git
cd mnemo
pnpm install
pnpm dev                                 # watch all packages
pnpm test                                # full matrix
pnpm check                               # Biome
```

Open a PR against `main` from a feature branch (`feat/...`, `fix/...`,
`docs/...`). Keep changes scoped — if you're going past ~500 LoC outside of
tests, split it.

---

## Code of Conduct

Be precise, be kind, be patient. Disagreements about design get resolved through
ADRs (see below), not through commit force-pushes or hot takes in PR threads.

---

## Setup requirements

| Tool | Version |
|------|---------|
| Node | 20.10 or 22 LTS |
| pnpm | 9.x |
| (optional) Bun | latest |
| (optional) Ollama | latest — needed for embedding tests |

On Windows, `better-sqlite3` may need the Visual Studio Build Tools or a
prebuilt binary (pnpm should pick the prebuild automatically on supported Node
versions).

---

## Branching & commits

- `main` — protected, always deployable.
- Feature branches: `feat/<scope>-<short-name>`.
- Bug fixes: `fix/<scope>-<short-name>`.
- Doc-only: `docs/<topic>`.
- Exploratory: `experiment/<topic>` — never merged by default.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): summary

[optional body]

[optional footer]
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
`build`, `ci`, `chore`, `revert`.

Common scopes: `core`, `client`, `cli`, `inspector`, `embeddings`, `docs`,
`repo`, `lain` (for changes touching cross-module conventions).

---

## Test-first

Every public-API change starts with a failing test:

1. Write the test (red).
2. Implement the minimum to go green.
3. Refactor while staying green.
4. Commit in two steps: `test:` then `feat:`.

Exceptions: typo fixes, UI tweaks, copy edits — no new test required.

---

## Adding an ADR

When you make a non-trivial architectural decision, drop a file in
`docs/ADR/NNNN-<slug>.md` using the template at the top of `docs/ADR/README.md`.

ADRs with **Impact Lain = Famille** (i.e. they set a convention every future
`@giid/lain-*` module will inherit) need explicit sign-off from Grégory before
merge.

---

## Releasing

Releases are cut via [Changesets](.changeset/README.md):

```bash
pnpm changeset            # describe your change
git commit -m "chore(repo): add changeset for <topic>"
```

CI consumes the changesets on `main`, bumps versions, updates per-package
CHANGELOGs, and publishes to npm. The five publishable packages move together
via the `linked` config.

---

## Style & tooling

- Formatter / linter: **Biome** (`pnpm check`, `pnpm fix`).
- TypeScript: **strict + noUncheckedIndexedAccess**. No `any` exported.
- Naming: see [`CLAUDE.md`](./CLAUDE.md) — `Mnemo` (product), `@giid/lain-mnemo`
  (package), `.mnemo` (file extension), `mnemo` (CLI binary). Never `Mneme`,
  `Mnémo`, `MNEMO`.
- URLs: always `https://mnemo.giid.fr` in code, docs, commits. The defensive
  domain `mnemo.dev` is **never** mentioned in user-facing material.

---

## Security disclosures

Please **do not** open public issues for security vulnerabilities. See
[SECURITY.md](./SECURITY.md) for the private disclosure channel.

---

## Getting help

- Long-form spec: [`docs/CDC.md`](./docs/CDC.md).
- Operational guidance (especially if you use Claude Code): [`CLAUDE.md`](./CLAUDE.md).
- Open a Discussion on GitHub for design questions, an Issue for bugs.

Thank you. ✦

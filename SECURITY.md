# Security Policy

## Supported versions

Mnemo is currently in **v0 / specification phase**. Once v1.0 ships, the support
matrix will be:

| Version | Status               | Receives security fixes |
|---------|----------------------|-------------------------|
| 1.x     | Current major        | ✅                       |
| 0.x     | Pre-release          | ✅ (until v1.0 ships)    |
| < 0.x   | n/a                  | —                       |

We will add new majors to the matrix as they ship, keeping at least the latest
two majors supported.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, email **security@giid.fr** with:

- A description of the issue and its impact.
- Steps to reproduce (a minimal proof-of-concept is ideal).
- The affected version(s) and runtime (Node / Bun / browser).
- Your name / handle for credit (or "anonymous" if you prefer).

We commit to:

- Acknowledging receipt within **72 hours**.
- A first triage assessment within **7 days**.
- A coordinated disclosure window of **90 days** by default, shorter if a fix
  is already in users' hands.

PGP key fingerprint will be published here before v1.0.

## Scope

In-scope (we want to hear about these):

- The `@giid/lain-mnemo` core engine (SQL injection paths, embedding handling,
  schema validation bypass, integrity violations).
- The `@giid/lain-mnemo-client` SDK (prepared-statement bypass, type confusion).
- The `mnemo` CLI (path traversal, command injection via flags).
- The `@giid/lain-mnemo-inspector` web UI (XSS, CSRF, read-only bypass).
- Cryptographic claims about `.mnemo` files (none today — Mnemo intentionally
  delegates encryption to `age` / `gpg` external layers).

Out of scope:

- Vulnerabilities in Ollama, sql.js, better-sqlite3 themselves — report those
  upstream. We'll pull patches as they land.
- DoS via deliberately corrupted local `.mnemo` files — by design, the user
  owns the file; if they corrupt it, that's local-only impact.

## Hall of fame

Maintained at [`docs/SECURITY-HALL-OF-FAME.md`](./docs/SECURITY-HALL-OF-FAME.md)
(to be created on first valid report).

## Disclosures issued

None to date.

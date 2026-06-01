# mnemo — CLI

> Companion CLI for [Mnemo](https://mnemo.giid.fr). Init, inspect, audit, export
> `.mnemo` files from the terminal.
>
> Part of the [`@giid/lain-*`](https://mnemo.giid.fr) ecosystem.

[![npm](https://img.shields.io/npm/v/mnemo.svg)](https://www.npmjs.com/package/mnemo)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](../../LICENSE-MIT)

## Install

```bash
npm install -g mnemo
```

## Commands (v0.1)

```bash
mnemo init <path> [--agent <name>] [--embeddings ollama|openai|mock] \
                  [--model <model>] [--dim <n>] [--force]

mnemo show <path> [--json]
mnemo verify <path> [--json]
```

## Roadmap

Coming in upcoming sprints (per [CDC §5](../../docs/CDC.md#5-cli-compagnon-mnemo)):

```bash
mnemo recall <path> <query> [--limit N] [--threshold 0.7] [--json]
mnemo facts  <path> [--entity <name>] [--predicate <p>] [--status active]
mnemo audit  <path> <fact-uuid>
mnemo inspect <path>             # opens http://localhost:7777
mnemo export <path> [--format jsonl|json] [--out FILE]
mnemo stats  <path>
mnemo fork   <path> --to <path>
mnemo merge  <a> <b> [--strategy prefer-newer|manual]
mnemo migrate <path> [--to 1.1.0]
```

## License

[MIT](../../LICENSE-MIT).

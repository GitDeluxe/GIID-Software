# About Lain

> Lain is GIID's stack for **L**ocal **A**I **N**ative systems —
> agents that run locally, own their data, and don't need the cloud to
> function.

Mnemo is the **first published module** of this family. It lays down the
memory layer. The other modules — already named, scoped, and reserved
on npm — will plug into Mnemo using the conventions Mnemo itself
establishes.

## The five-module map

```
┌─────────────────────────────────────────────────────────────┐
│                   @giid/lain-* ecosystem                     │
│                                                              │
│   ┌─────────────┐    ┌─────────────┐    ┌──────────────┐   │
│   │ lain-mnemo  │◄──►│  lain-bus   │◄──►│ lain-agent   │   │
│   │  (memory)   │    │  (events)   │    │ (orchestrate)│   │
│   └─────────────┘    └─────────────┘    └──────────────┘   │
│         ▲                                       │           │
│         │                                       ▼           │
│   ┌─────────────┐                        ┌──────────────┐  │
│   │ lain-vault  │                        │ lain-forge   │  │
│   │ (secrets)   │                        │ (tools)      │  │
│   └─────────────┘                        └──────────────┘  │
│                                                              │
│       All file-first. All local-first. All AGPL/MIT.        │
└─────────────────────────────────────────────────────────────┘
```

| Module               | Status         | Job                                                |
|----------------------|----------------|----------------------------------------------------|
| `@giid/lain-mnemo`   | **v0.1 — shipping** | Memory: episodes / facts / entities / provenance |
| `@giid/lain-bus`     | spec / planned | Event bus between local agents                     |
| `@giid/lain-agent`   | spec / planned | Agent orchestration; chains Mnemo + LLMs           |
| `@giid/lain-vault`   | spec / planned | Local secret store (API keys, tokens)              |
| `@giid/lain-forge`   | spec / planned | Local tool registry (callable from agents)         |

Subdomains on `giid.fr` follow the same map:

- `mnemo.giid.fr` ← v1.0 (this project)
- `lain.giid.fr`  ← family hub (coming alongside v1.0)
- `bus.giid.fr`, `agent.giid.fr`, `vault.giid.fr`, `forge.giid.fr` ← future

## Conventions established by Mnemo

Because Mnemo is the **first** published module, every convention Mnemo
defines becomes the default for every future Lain module. The most
important ones — all enforced by [ADRs](./ADR/):

### File-first

Every Lain module that owns durable data stores it in **a single file
the user owns**, in a format every standard tool can open (SQLite,
JSON, YAML — never a proprietary binary). For Mnemo that's `.mnemo`;
for `lain-vault` it'll be `.vault` (probably an age-encrypted JSON);
for `lain-bus` an append-only log.

### Magic header

Every Lain module embeds its identity in its file's metadata block.
Mnemo's check:

```sql
SELECT value FROM mnemo_meta WHERE key = 'lain_family';
-- must equal '@giid/lain-mnemo'
```

`lain-vault` will check `vault_meta.lain_family = '@giid/lain-vault'`,
`lain-bus` will check `bus_meta.lain_family = '@giid/lain-bus'`, and so
on. Opening a foreign file by accident gives a clear error.

### Local-first

Every module works **without an internet connection**. External
services — including LLMs and embedders — are optional, configured
explicitly, and never required for the module to function. Mnemo's
default embedder is Ollama on `localhost`; `lain-agent` will default
to local LLM runtimes (Ollama, llama.cpp, MLX) before any cloud
provider.

### TypeScript-first + multi-runtime

Every module ships:

- A single TypeScript source tree.
- ESM + CJS bundles via `tsup`.
- Node, Bun, Deno, and browser entry points via the `exports` map.
- Strict types, no `any` exported.

See [ADR-0002](./ADR/0002-multi-runtime-strategy.md) for the Mnemo
implementation pattern.

### Licensing split

- **Core engine**: AGPL-3.0. Forks running as hosted services must
  remain open source.
- **Client SDK, CLI, UI**: MIT. Embed anywhere, including proprietary
  apps.

The licensing boundary always sits at the **package boundary**, never
inside a package. Audit-friendly.

### ADRs

Every non-trivial architectural decision lives in an ADR file. ADRs
with `Impact Lain = Famille` (currently 0001, 0003, 0006) propagate to
every future module — changing them requires explicit sign-off from
Grégory.

## How modules will compose

Mnemo doesn't depend on the other Lain modules — it's strictly
standalone. But it's designed so they can subscribe to its mutations
without monkey-patching:

```ts
// Future shape, when lain-bus ships:
import { Mnemo } from '@giid/lain-mnemo-client';
import { Bus } from '@giid/lain-bus-client';

const memory = await Mnemo.open('./greg.mnemo', { agent: 'app' });
const bus = await Bus.open('./events.bus');

memory.on('fact.create', async (fact) => {
  await bus.publish({ topic: 'memory.fact.created', payload: fact });
});

// Or via lain-agent:
import { Agent } from '@giid/lain-agent';
const agent = new Agent({ memory, bus });
```

We deliberately ship Mnemo **without** these hooks today — the event
contract belongs in an ADR with `Impact Lain = Famille`, which will be
landed alongside `@giid/lain-bus`'s first published spec.

## Where to follow the family

- **Repo**: [github.com/giid-fr](https://github.com/giid-fr) (Mnemo
  first, others to follow).
- **Docs**: [mnemo.giid.fr](https://mnemo.giid.fr) (and
  [lain.giid.fr](https://lain.giid.fr) for the hub once it ships).
- **Reach Grégory**: greg@giid.fr.

> *"Lain is GIID's stack for Local AI Native systems. Mnemo is its
> memory layer — a file you own, not a service you rent."*

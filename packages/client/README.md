# @giid/lain-mnemo-client

> Fluent SDK for [Mnemo](https://mnemo.giid.fr). The package most consumers
> should `pnpm add`.
>
> Part of the [`@giid/lain-*`](https://mnemo.giid.fr) ecosystem.

[![npm](https://img.shields.io/npm/v/@giid/lain-mnemo-client.svg)](https://www.npmjs.com/package/@giid/lain-mnemo-client)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](../../LICENSE-MIT)

---

```ts
import { Mnemo } from '@giid/lain-mnemo-client';

const memory = await Mnemo.open('./greg.mnemo', { agent: 'claude-code' });

await memory.remember({
  content: 'Geny mentioned Vietnamese cuisine',
  actor: 'Geny',
  occurredAt: new Date(),
});

const results = await memory.recall('Geny food preferences', { limit: 10 });

await memory.close();
```

## Status

**v0.1 scaffold.** Open / meta / close are wired. Episode/fact CRUD, recall,
contradict, fork/merge ship across the Week 3-4 sprint (see
[CDC §7](../../docs/CDC.md#7-milestones-8-semaines)).

## License

[MIT](../../LICENSE-MIT). The underlying engine (`@giid/lain-mnemo`) is AGPL —
embedding the client in a closed-source app is fine, embedding the engine in a
hosted service is not.

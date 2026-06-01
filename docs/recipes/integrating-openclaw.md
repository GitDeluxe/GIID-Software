# Recipe — Integrating Mnemo with OpenClaw

> Persistent memory for an OpenClaw-orchestrated local agent.

[OpenClaw](https://github.com/giid-fr/openclaw) is GIID's local agent
runtime. Mnemo is the natural memory layer for it: both are file-first,
both are part of the `@giid/*` ecosystem, both speak TypeScript.

> Note: this recipe targets OpenClaw ≥ 0.4. If you're on an earlier
> version, the hook API is slightly different — see the OpenClaw
> changelog.

## 1. Install

In your OpenClaw project:

```bash
pnpm add @giid/lain-mnemo-client @giid/lain-mnemo-embeddings better-sqlite3
```

## 2. Bootstrap a memory file

```bash
mnemo init ./agent.mnemo --agent=openclaw
```

## 3. The OpenClaw memory provider

```ts
// src/memory-provider.ts
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';
import type { MemoryProvider } from 'openclaw';

export async function createMnemoProvider(
  agent: string = 'openclaw',
): Promise<MemoryProvider> {
  const memory = await Mnemo.open('./agent.mnemo', {
    agent,
    embeddings: new OllamaAdapter(),
  });

  return {
    async remember(content, ctx) {
      await memory.remember({
        content,
        actor: ctx?.actor,
        source: ctx?.sourceRef,
        metadata: ctx?.metadata,
      });
    },

    async recall(query, opts = {}) {
      const results = await memory.recall(query, {
        limit: opts.limit ?? 10,
        threshold: opts.threshold ?? 0.6,
        filter: opts.filter,
      });
      return results.map((r) =>
        r.kind === 'episode'
          ? { content: r.episode.content, similarity: r.similarity, kind: 'episode' as const }
          : { content: `${r.fact.predicate}=${r.fact.value}`, similarity: r.similarity, kind: 'fact' as const },
      );
    },

    async assertFact(entity, predicate, value, opts = {}) {
      const e = memory.entity(entity, opts.entityKind);
      return e.assert(predicate, value, { confidence: opts.confidence });
    },

    async shutdown() {
      await memory.close();
    },
  };
}
```

## 4. Wire it into the OpenClaw runtime

```ts
// src/main.ts
import { OpenClaw } from 'openclaw';
import { createMnemoProvider } from './memory-provider';

const memory = await createMnemoProvider();

const agent = new OpenClaw({
  llm: { provider: 'ollama', model: 'llama3.2' },
  memory,
  tools: [/* … */],
});

await agent.run({ goal: 'Plan a trip to Hanoi based on prior preferences' });
```

## 5. Automatic episode capture

For deeper integration, hook into OpenClaw's pre/post-action lifecycle
to record every tool call as an episode:

```ts
agent.on('action.complete', async (action, result) => {
  await memory.remember(
    `Tool ${action.tool} returned ${JSON.stringify(result).slice(0, 200)}`,
    { actor: action.tool, sourceRef: `openclaw:${action.id}` },
  );
});

agent.on('contradiction.detected', async (factA, factB) => {
  // OpenClaw v0.4+ surfaces contradictions automatically.
  const m = await memory; // your provider
  await m.contradict?.(factA, factB, { resolution: 'unresolved' });
});
```

## 6. Sharing memory between OpenClaw and Claude Code

If a developer's local Claude Code and the OpenClaw agent should share
context, point them at the **same** file with **different agents**:

- `.claude/memory.ts` opens with `agent: 'claude-code'`.
- OpenClaw opens with `agent: 'openclaw'`.

Every fact reinforce, contradict or forget will be tagged so a human
can review who said what:

```bash
mnemo audit ./agent.mnemo <fact-uuid>
# →   create     claude-code  2026-05-15T12:00Z
#     reinforce  openclaw     2026-05-16T09:32Z  ←episode#42
#     reinforce  user         2026-05-17T11:05Z  "confirmed in standup"
```

## 7. Inspecting from the OpenClaw dashboard

OpenClaw ≥ 0.4 ships a built-in dashboard. Mnemo's Inspector binds on
a different port (7777 vs OpenClaw's 7700), so you can run both
side-by-side:

```bash
openclaw dashboard --port 7700 &
mnemo inspect ./agent.mnemo --port 7777
```

## See also

- [Core Concepts](../core-concepts.md)
- [Inspector Guide](../inspector-guide.md)
- [Integrating Claude Code](./integrating-claude-code.md) — for the
  multi-agent shared memory pattern.

# Recipe — Integrating Mnemo with Claude Code

> Give Claude Code a persistent, auditable memory across sessions.

Claude Code's session memory is ephemeral by default. Plugging Mnemo
in gives it a `.mnemo` file that survives every session, is fully
auditable, and can be shared across projects via `git` or `age`.

## 1. Project setup

```bash
cd my-project/
npm install --save-dev @giid/lain-mnemo-client \
                       @giid/lain-mnemo-embeddings \
                       better-sqlite3
mnemo init ./.claude/memory.mnemo --agent=claude-code
```

Add `.claude/memory.mnemo` to your `.gitignore` if it'll carry
sensitive context — or commit it if you want shared team memory.

## 2. A tiny memory helper

Create `.claude/memory.ts` in your project:

```ts
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';

let cached: Promise<Mnemo> | null = null;

export function memory(): Promise<Mnemo> {
  if (cached !== null) return cached;
  cached = Mnemo.open('./.claude/memory.mnemo', {
    agent: 'claude-code',
    embeddings: new OllamaAdapter(),
  });
  return cached;
}

export async function remember(content: string, opts?: {
  actor?: string;
  extract?: { entity: string; predicate: string; value: string };
}): Promise<void> {
  const m = await memory();
  await m.remember({ content, ...opts });
}

export async function recall(query: string, limit = 5): Promise<string[]> {
  const m = await memory();
  const results = await m.recall(query, { limit });
  return results.flatMap((r) => (r.kind === 'episode' ? [r.episode.content] : []));
}
```

## 3. Wire it into your Claude Code prompts

In your project's `CLAUDE.md` (or a slash-command file under
`.claude/commands/`), reference the memory helper. Example pattern:

```markdown
# CLAUDE.md

## Memory access

The project has persistent memory at `.claude/memory.mnemo` (see
`.claude/memory.ts`).

When the user mentions a fact about themselves, the project, a
collaborator, or a decision, you SHOULD:

1. Record an episode via `await remember(content, { actor, extract })`.
2. Before answering questions about past decisions, call
   `await recall(query, 5)` and incorporate the results.

To inspect what the project remembers:

  `mnemo show ./.claude/memory.mnemo`
  `mnemo inspect ./.claude/memory.mnemo`
```

## 4. Example session

```ts
import { remember, recall } from './.claude/memory';

// At the end of a planning conversation:
await remember(
  'Decided to use Mnemo as the memory layer for the agent prototype',
  {
    actor: 'team',
    extract: {
      entity: 'prototype',
      predicate: 'uses_memory_layer',
      value: 'Mnemo',
    },
  },
);

// In a later session:
const past = await recall('what memory layer did we pick for the prototype?');
//  → ['Decided to use Mnemo as the memory layer for the agent prototype']
```

## 5. Audit what Claude knows

```bash
mnemo inspect ./.claude/memory.mnemo
# → Dashboard / Entities / Episodes / Facts / Contradictions / Audit Trail
```

The **Audit Trail** screen shows every operation Claude has performed
on the memory, filterable by agent name (`claude-code`) and operation
(`create`, `reinforce`, `contradict`, …).

## 6. Sharing memory across machines

Because `.mnemo` is a standard SQLite file:

```bash
# Encrypt with age
age -e -i ~/.config/age/key.txt ./.claude/memory.mnemo -o memory.mnemo.age

# Commit the encrypted bundle to git
git add memory.mnemo.age && git commit -m "memory: snapshot 2026-05-23"

# On another machine
age -d -i ~/.config/age/key.txt memory.mnemo.age > ./.claude/memory.mnemo
```

## 7. Multi-agent shared memory

If you have multiple agents working on the same project (Claude Code +
OpenClaw + a custom n8n flow), point them all at the same `.mnemo`
file with different `agent` identifiers:

```ts
// Claude Code
const m = await Mnemo.open('./shared.mnemo', { agent: 'claude-code', ... });

// OpenClaw
const m = await Mnemo.open('./shared.mnemo', { agent: 'openclaw', ... });

// n8n flow
const m = await Mnemo.open('./shared.mnemo', { agent: 'n8n-router', ... });
```

The provenance chain on every fact will record exactly which agent
created or reinforced it. Inspector's Audit Trail makes the
multi-agent flow legible.

## See also

- [Getting Started](../getting-started.md)
- [API Reference](../reference/api.md)
- [Inspector Guide](../inspector-guide.md)

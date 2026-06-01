# Migrating from LangChain Memory

> LangChain's memory abstractions evolved several times (`ConversationBufferMemory`,
> `VectorStoreRetrieverMemory`, `LangGraph` checkpointers). This guide
> covers the common case: `VectorStoreRetrieverMemory` backed by a
> vector DB.

## Conceptual mapping

| LangChain | Mnemo |
|---|---|
| `BaseChatMessageHistory` | `episodes` table (one row per turn) |
| `VectorStoreRetrieverMemory.save_context(in, out)` | `memory.remember({ content: in + ' → ' + out })` |
| `VectorStoreRetrieverMemory.load_memory_variables({"input": q})` | `await memory.recall(q, { limit })` |
| `Chroma`, `Pinecone`, `FAISS` vector store | Embeddings stored inline in `episodes.embedding` |
| `OpenAIEmbeddings()` | `OllamaAdapter()` by default, or write a custom adapter |
| `RunnableWithMessageHistory` session_id | `episodes.actor` field |

## Port a typical chain

### Before — LangChain.js

```ts
import { ChatOpenAI } from '@langchain/openai';
import { Chroma } from '@langchain/community/vectorstores/chroma';
import { OpenAIEmbeddings } from '@langchain/openai';
import { VectorStoreRetrieverMemory } from 'langchain/memory';

const vectorStore = await Chroma.fromTexts([], [], new OpenAIEmbeddings(), {
  collectionName: 'chat-memory',
});

const memory = new VectorStoreRetrieverMemory({
  vectorStoreRetriever: vectorStore.asRetriever({ k: 5 }),
  memoryKey: 'history',
  inputKey: 'input',
});

await memory.saveContext(
  { input: 'My name is Greg' },
  { output: 'Nice to meet you, Greg.' },
);

const ctx = await memory.loadMemoryVariables({ input: 'Who am I?' });
// ctx.history = "input: My name is Greg\noutput: Nice to meet you, Greg."
```

### After — Mnemo

```ts
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';

const memory = await Mnemo.open('./chat.mnemo', {
  agent: 'chat-app',
  embeddings: new OllamaAdapter(),
});

// Equivalent of saveContext
await memory.remember({
  content: 'user: My name is Greg\nassistant: Nice to meet you, Greg.',
  actor: 'session-42',
  source: 'chat-turn-1',
});

// Equivalent of loadMemoryVariables
const results = await memory.recall('Who am I?', {
  filter: { actor: 'session-42' },
  limit: 5,
});
const history = results
  .filter((r) => r.kind === 'episode')
  .map((r) => r.episode.content)
  .join('\n---\n');
```

## Why the actor field replaces session_id

LangChain's `RunnableWithMessageHistory` uses a `session_id` string to
namespace per-user history. Mnemo uses `episodes.actor` for the
same job but adds two things:

1. **Provenance distinguishes who recorded the message** (the `agent`
   field) from **who the message is about** (the `actor` field). Useful
   when a moderator agent reviews a user's chat.
2. **`actor` is queryable** via the SQL Console and the Inspector's
   Episodes screen — sessions become observable, not just opaque
   strings.

## Multi-session example

```ts
async function chat(sessionId: string, userInput: string, llmResponse: string) {
  await memory.remember({
    content: `user: ${userInput}\nassistant: ${llmResponse}`,
    actor: sessionId,
    source: `chat-${sessionId}`,
  });
}

async function recallForSession(sessionId: string, query: string) {
  const r = await memory.recall(query, {
    filter: { actor: sessionId },
    limit: 5,
  });
  return r.map((e) => (e.kind === 'episode' ? e.episode.content : '')).join('\n');
}
```

## Extracting facts (vs LangChain's `ConversationEntityMemory`)

LangChain's `ConversationEntityMemory` uses an LLM to extract entity
mentions and store key-value pairs. Mnemo gives you the same shape
via the `extract` field on `remember()`:

```ts
await memory.remember({
  content: 'My name is Greg and I live in Saint-Maurice.',
  actor: 'session-42',
  extract: { entity: 'Greg', predicate: 'lives_in', value: 'Saint-Maurice' },
});

const greg = memory.entity('Greg', 'person');
const facts = greg.facts();
//  → [{ predicate: 'lives_in', value: 'Saint-Maurice', confidence: 1.0, support: 1, ... }]
```

For automatic extraction (let an LLM run on the content first), wrap
this in your own pipeline — Mnemo does not ship an LLM extractor
in v1.0 (planned for `@giid/lain-agent`).

## What you gain

- **One file** vs a Chroma/Pinecone-managed vector store + a
  message-history backend.
- **Full provenance** of every memory mutation.
- **CLI + Inspector** for exploration.
- **Standard SQLite** — every tool you already know works.

## What you give up (today)

- LangChain's massive ecosystem of pre-built chains. Mnemo is the
  memory layer; you'll still call your LLM via your own code or via
  `langchain` itself (passing `recall` results in as context).
- Built-in cloud sync. Mnemo is intentionally local; pair with
  Syncthing, `rsync`, or `git lfs`.

## See also

- [Migrating from mem0](./from-mem0.md) — similar shape, simpler
  surface.
- [Integrating Claude Code](../recipes/integrating-claude-code.md) —
  the equivalent of a LangChain `RunnableWithMessageHistory` wrapping
  a `Mnemo` session.

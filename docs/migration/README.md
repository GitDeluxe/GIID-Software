# Migration Guides

Porting from another memory system to Mnemo.

| From | Guide |
|---|---|
| [mem0](./from-mem0.md) | Conceptual mapping + a Python → TypeScript port |
| [LangChain Memory](./from-langchain-memory.md) | `VectorStoreRetrieverMemory` and friends → Mnemo equivalents |

Looking for **migrations between Mnemo versions**? Those live in
[`packages/core/src/migrations/`](../../packages/core/src/migrations/)
as integer-prefixed `.sql` files. None ship in v1.0.0.

If you ported from a memory system not listed here, please open a PR
adding a guide — the convention is one file per source, comparison
table at the top, a working port example, what-you-gain / what-you-give-up.

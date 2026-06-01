# @giid/lain-mnemo-embeddings

> Embedding adapters for [Mnemo](https://mnemo.giid.fr) — Ollama (default),
> Mock (tests), OpenAI (v0.3).
>
> Part of the [`@giid/lain-*`](https://mnemo.giid.fr) ecosystem.

[![npm](https://img.shields.io/npm/v/@giid/lain-mnemo-embeddings.svg)](https://www.npmjs.com/package/@giid/lain-mnemo-embeddings)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](../../LICENSE-MIT)

## Adapters

| Adapter | Subpath import | Network | Default |
|---------|----------------|---------|---------|
| Ollama  | `@giid/lain-mnemo-embeddings/ollama` | Local Ollama daemon | ✅ |
| Mock    | `@giid/lain-mnemo-embeddings/mock`   | None (synthetic)    | — |
| OpenAI  | `@giid/lain-mnemo-embeddings/openai` (v0.3) | OpenAI API | — |

## Usage

```ts
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';

const adapter = new OllamaAdapter({ model: 'nomic-embed-text', dim: 768 });
const memory = await Mnemo.open('./greg.mnemo', {
  agent: 'claude-code',
  embeddings: adapter,
});
```

## Writing a custom adapter

Implement the `EmbeddingAdapter` interface:

```ts
import type { EmbeddingAdapter } from '@giid/lain-mnemo-embeddings';

export class MyAdapter implements EmbeddingAdapter {
  readonly model = 'my-model';
  readonly dim = 512;
  async embed(text: string): Promise<Float32Array> { /* ... */ }
  async embedMany(texts: readonly string[]): Promise<Float32Array[]> { /* ... */ }
}
```

## License

[MIT](../../LICENSE-MIT).

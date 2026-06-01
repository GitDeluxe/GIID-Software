# Recipe — Integrating Ollama

> The default Mnemo configuration. Local, free, no API key, no rate
> limits.

## 1. Install Ollama

```bash
# macOS
brew install ollama

# Linux
curl -fsSL https://ollama.com/install.sh | sh

# Windows — installer from https://ollama.com/download
```

## 2. Pull the default embedding model

```bash
ollama pull nomic-embed-text
```

This is a 274 MB download. The model produces **768-dim embeddings**,
which is what Mnemo defaults to. Other compatible models:

| Model | Dim | Notes |
|---|---|---|
| `nomic-embed-text` | 768 | **Default**, balanced quality/size |
| `mxbai-embed-large` | 1024 | Stronger semantic signal, ~670 MB |
| `all-minilm` | 384 | Smaller / faster, weaker semantic signal |

## 3. Start the daemon

```bash
ollama serve
# Listens on http://localhost:11434
```

Verify:

```bash
curl http://localhost:11434/api/embeddings \
  -d '{"model":"nomic-embed-text","prompt":"hello"}'
# → { "embedding": [0.1, -0.2, ...] }   (768 floats)
```

## 4. Wire it into Mnemo

### CLI

The CLI uses Ollama by default — no flag needed:

```bash
mnemo init ./greg.mnemo --agent=claude-code
mnemo recall ./greg.mnemo "Greg's preferences"
```

Override the URL if your Ollama lives elsewhere:

```bash
mnemo recall ./greg.mnemo "query" --ollama-url=http://my-server:11434
```

### Programmatic

```ts
import { Mnemo } from '@giid/lain-mnemo-client';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';

const adapter = new OllamaAdapter({
  baseUrl: 'http://localhost:11434',
  model: 'nomic-embed-text',
  dim: 768,
  timeoutMs: 10_000,
  retries: 2,
});

const memory = await Mnemo.open('./greg.mnemo', {
  agent: 'my-app',
  embeddings: adapter,
});
```

## 5. Use a different model

Switching models requires a **fresh** `.mnemo` file (the embedding
dimension is fixed per file — see [ADR-0004](../ADR/0004-embeddings-storage-format.md)).
A future `mnemo migrate --re-embed` will allow in-place migration.

```bash
ollama pull mxbai-embed-large
mnemo init ./greg-2.mnemo --model=mxbai-embed-large --dim=1024
```

## 6. Common issues

### "Ollama embeddings backend unreachable"

→ Daemon not running. `ollama serve` and retry.

### "EMBEDDING_DIM_MISMATCH: file embedding_dim is 768 but adapter 'mxbai-embed-large' produces dim 1024"

→ The `.mnemo` was created with a different model. Either re-init the
file with `--model=mxbai-embed-large` or stick with the original model.

### Slow first recall

The first call to a model can take 5-30s while Ollama warms up. The
SDK retries by default (`retries: 2`, `timeoutMs: 10_000`) — but if
that's not enough, bump them:

```ts
new OllamaAdapter({ timeoutMs: 60_000, retries: 5 })
```

### Skipping Ollama for tests

Use `MockAdapter` — deterministic, no network, dim configurable:

```ts
import { MockAdapter } from '@giid/lain-mnemo-embeddings/mock';
const memory = await Mnemo.open(':memory:', {
  agent: 't', embeddings: new MockAdapter({ dim: 768 })
});
```

## See also

- [Embeddings package README](../../packages/embeddings/README.md)
- [Adapter contract source](../../packages/embeddings/src/index.ts)

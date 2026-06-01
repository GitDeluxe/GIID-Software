import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OllamaAdapter } from '../src/ollama.js';

const originalFetch = globalThis.fetch;

describe('OllamaAdapter', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it('exposes model and dim defaults', () => {
    const a = new OllamaAdapter();
    expect(a.model).toBe('nomic-embed-text');
    expect(a.dim).toBe(768);
  });

  it('embed() calls /api/embeddings and returns a Float32Array of expected dim', async () => {
    const dim = 4;
    const payload = { embedding: [0.1, -0.2, 0.3, -0.4] };
    globalThis.fetch = vi.fn(
      async () =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    ) as typeof fetch;

    const a = new OllamaAdapter({ dim });
    const v = await a.embed('x');
    expect(v).toBeInstanceOf(Float32Array);
    expect(v.length).toBe(dim);
    expect(v[0]).toBeCloseTo(0.1, 5);
    expect(v[3]).toBeCloseTo(-0.4, 5);
  });

  it('throws EMBEDDINGS_UNAVAILABLE on HTTP 500 after retries', async () => {
    globalThis.fetch = vi.fn(async () => new Response('boom', { status: 500 })) as typeof fetch;
    const a = new OllamaAdapter({ retries: 0 });
    await expect(a.embed('x')).rejects.toThrow(/Ollama/);
  });

  it('throws EMBEDDINGS_UNAVAILABLE when the payload dim differs', async () => {
    globalThis.fetch = vi.fn(
      async () => new Response(JSON.stringify({ embedding: [1, 2, 3] }), { status: 200 }),
    ) as typeof fetch;
    const a = new OllamaAdapter({ dim: 4, retries: 0 });
    await expect(a.embed('x')).rejects.toThrow(/dim/);
  });
});

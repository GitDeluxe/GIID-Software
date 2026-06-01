/**
 * Mock embedding adapter — deterministic, network-free.
 *
 * Used by every test in the monorepo that doesn't need a real semantic
 * signal. Produces stable vectors derived from a hash of the input, so
 * `embed(x) === embed(x)` byte-for-byte across calls and processes.
 *
 * @packageDocumentation
 */

import { type EmbeddingAdapter, bindNaiveBatch } from './index.js';

export interface MockAdapterOptions {
  /** Embedding dimension. Default: `768` (matches nomic-embed-text). */
  dim?: number;
  /** Reported model name. Default: `'mock'`. */
  model?: string;
}

/**
 * Deterministic synthetic embedding adapter.
 *
 * The vector is built by an xorshift-driven PRNG seeded with a 32-bit FNV-1a
 * hash of the input string. The output is normalised to unit length so
 * cosine similarity behaves intuitively.
 *
 * @example
 * ```ts
 * import { MockAdapter } from '@giid/lain-mnemo-embeddings/mock';
 *
 * const adapter = new MockAdapter({ dim: 4 });
 * const a = await adapter.embed('hello');
 * const b = await adapter.embed('hello');
 * console.log(a.toString() === b.toString()); // true
 * ```
 */
export class MockAdapter implements EmbeddingAdapter {
  public readonly model: string;
  public readonly dim: number;

  constructor(opts: MockAdapterOptions = {}) {
    this.model = opts.model ?? 'mock';
    this.dim = opts.dim ?? 768;
  }

  public async embed(text: string): Promise<Float32Array> {
    return synthesize(text, this.dim);
  }

  public embedMany = bindNaiveBatch(this);
}

// ──────────────────────────────────────────────────────────────────────────

function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

function synthesize(text: string, dim: number): Float32Array {
  const v = new Float32Array(dim);
  // xorshift32 seeded by the input hash. Seed must be non-zero.
  let state = fnv1a32(text) || 0xdeadbeef;
  for (let i = 0; i < dim; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    // Map to [-1, 1) using the top 24 bits for resolution.
    v[i] = (state / 0xffffffff) * 2 - 1;
  }
  // Normalise to unit length so cosine similarity is well-behaved.
  let mag = 0;
  for (let i = 0; i < dim; i++) mag += (v[i] as number) ** 2;
  const norm = Math.sqrt(mag) || 1;
  for (let i = 0; i < dim; i++) v[i] = (v[i] as number) / norm;
  return v;
}

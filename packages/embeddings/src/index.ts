/**
 * `@giid/lain-mnemo-embeddings` — adapter interface and registry.
 *
 * Each adapter implements `EmbeddingAdapter`. Mnemo's client passes one of
 * them to `Mnemo.open()`; the adapter is then called whenever an episode or
 * fact needs a vector.
 *
 * Built-in adapters:
 *
 * - {@link OllamaAdapter} — local Ollama daemon (default).
 * - {@link MockAdapter} — deterministic synthetic vectors for tests.
 * - `OpenAIAdapter` — coming in v0.3 (opt-in, requires API key).
 *
 * @packageDocumentation
 */

import { MnemoError } from '@giid/lain-mnemo';

/**
 * Contract every embedding adapter satisfies.
 *
 * Adapters MUST return `Float32Array` (never `number[]`) so the engine can
 * pack them into BLOBs without an allocation.
 */
export interface EmbeddingAdapter {
  /** Human-readable identifier, written to `mnemo_meta.embedding_model`. */
  readonly model: string;
  /** Vector dimension, validated against `mnemo_meta.embedding_dim`. */
  readonly dim: number;
  /** Embed a single string. */
  embed(text: string): Promise<Float32Array>;
  /**
   * Embed many strings in one round-trip. Implementations SHOULD batch
   * internally; the engine calls this with batch sizes between 8 and 64
   * (see CDC §9).
   */
  embedMany(texts: readonly string[]): Promise<Float32Array[]>;
}

/**
 * Helper for adapters that only implement single-shot embedding: provides a
 * naive `embedMany` that loops over `embed`.
 */
export function bindNaiveBatch(
  adapter: Pick<EmbeddingAdapter, 'embed'>,
): (texts: readonly string[]) => Promise<Float32Array[]> {
  return async (texts) => {
    const out: Float32Array[] = [];
    for (const t of texts) {
      out.push(await adapter.embed(t));
    }
    return out;
  };
}

/**
 * Reusable error builder — call from any adapter that fails to reach its
 * backend, so error codes stay uniform across the family.
 */
export function unreachable(provider: string, cause?: unknown): MnemoError {
  return new MnemoError(
    'EMBEDDINGS_UNAVAILABLE',
    `${provider} embeddings backend unreachable`,
    cause,
  );
}

// Built-in adapters are exposed via subpath imports to keep the entry small.
export type { OllamaAdapter, OllamaAdapterOptions } from './ollama.js';
export type { MockAdapter, MockAdapterOptions } from './mock.js';

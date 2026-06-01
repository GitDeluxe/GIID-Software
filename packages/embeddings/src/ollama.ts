/**
 * Ollama embedding adapter — the default for Mnemo.
 *
 * Targets the `POST /api/embeddings` endpoint exposed by `ollama serve`.
 * The default model is `nomic-embed-text` (768d), chosen for its strong
 * quality / size ratio and full local execution.
 *
 * @packageDocumentation
 */

import { MnemoError } from '@giid/lain-mnemo';
import { type EmbeddingAdapter, bindNaiveBatch, unreachable } from './index.js';

/**
 * Options accepted by `OllamaAdapter`.
 */
export interface OllamaAdapterOptions {
  /** Base URL of the Ollama daemon. Default: `http://localhost:11434`. */
  baseUrl?: string;
  /** Embedding model name. Default: `nomic-embed-text`. */
  model?: string;
  /** Vector dimension this model produces. Default: `768` (nomic). */
  dim?: number;
  /** Request timeout, milliseconds. Default: `10_000`. */
  timeoutMs?: number;
  /** Number of retries on transient failure (network/5xx). Default: `2`. */
  retries?: number;
}

const DEFAULTS = {
  baseUrl: 'http://localhost:11434',
  model: 'nomic-embed-text',
  dim: 768,
  timeoutMs: 10_000,
  retries: 2,
} satisfies Required<OllamaAdapterOptions>;

/**
 * Ollama embeddings adapter.
 *
 * @example
 * ```ts
 * import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';
 *
 * const adapter = new OllamaAdapter();
 * const v = await adapter.embed('hello world');
 * console.log(v.length); // 768
 * ```
 */
export class OllamaAdapter implements EmbeddingAdapter {
  public readonly model: string;
  public readonly dim: number;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly retries: number;

  constructor(opts: OllamaAdapterOptions = {}) {
    this.model = opts.model ?? DEFAULTS.model;
    this.dim = opts.dim ?? DEFAULTS.dim;
    this.baseUrl = (opts.baseUrl ?? DEFAULTS.baseUrl).replace(/\/$/, '');
    this.timeoutMs = opts.timeoutMs ?? DEFAULTS.timeoutMs;
    this.retries = opts.retries ?? DEFAULTS.retries;
  }

  public async embed(text: string): Promise<Float32Array> {
    return this.callOnce(text);
  }

  public embedMany = bindNaiveBatch(this);

  private async callOnce(prompt: string, attempt = 0): Promise<Float32Array> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/api/embeddings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: this.model, prompt }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        if (res.status >= 500 && attempt < this.retries) {
          return this.callOnce(prompt, attempt + 1);
        }
        throw unreachable(`Ollama (HTTP ${res.status})`);
      }
      const json = (await res.json()) as { embedding?: number[] };
      if (!Array.isArray(json.embedding) || json.embedding.length !== this.dim) {
        throw unreachable(
          `Ollama returned unexpected payload (dim ${json.embedding?.length ?? 'n/a'} vs expected ${this.dim})`,
        );
      }
      return Float32Array.from(json.embedding);
    } catch (cause) {
      // MnemoError already carries the right code/message — never re-wrap.
      if (cause instanceof MnemoError) throw cause;

      if (
        attempt < this.retries &&
        cause instanceof Error &&
        (cause.name === 'AbortError' || cause.name === 'TypeError')
      ) {
        return this.callOnce(prompt, attempt + 1);
      }
      if (cause instanceof Error && cause.name === 'AbortError') {
        throw unreachable('Ollama (timeout)', cause);
      }
      throw unreachable('Ollama', cause);
    } finally {
      clearTimeout(timer);
    }
  }
}

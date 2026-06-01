/**
 * Embedding helpers — pack / unpack `Float32Array` ⇄ SQLite BLOB, and the
 * `cosine_sim` SQL function shared by both backends.
 *
 * See ADR-0004 for the storage format.
 *
 * @packageDocumentation
 */

import { MnemoError } from './errors.js';

/**
 * Pack a `Float32Array` into a little-endian byte sequence suitable for storing
 * in a SQLite BLOB column.
 */
export function packEmbedding(vec: Float32Array): Uint8Array {
  // Float32Array's underlying buffer is already little-endian on every target
  // platform Mnemo supports (x86_64, ARM64, WASM). The cast is allocation-free.
  return new Uint8Array(vec.buffer, vec.byteOffset, vec.byteLength);
}

/**
 * Unpack a SQLite BLOB into a `Float32Array` of `dim` elements.
 *
 * @throws {MnemoError} `EMBEDDING_DIM_MISMATCH` if the blob's byte length
 *   does not equal `dim × 4`.
 */
export function unpackEmbedding(blob: Uint8Array, dim: number): Float32Array {
  const expected = dim * 4;
  if (blob.byteLength !== expected) {
    throw new MnemoError(
      'EMBEDDING_DIM_MISMATCH',
      `embedding blob has ${blob.byteLength} bytes, expected ${expected} for dim=${dim}`,
    );
  }
  // Copy through a new ArrayBuffer to guarantee alignment (Float32 requires
  // 4-byte alignment which `blob` may not satisfy if it came from SQLite).
  const aligned = new ArrayBuffer(blob.byteLength);
  new Uint8Array(aligned).set(blob);
  return new Float32Array(aligned);
}

/**
 * Cosine similarity between two equally-sized vectors, returned as a value in
 * `[-1, 1]`. Returns `0` when either vector has zero magnitude.
 *
 * This is the pure-JS reference implementation, used both by the SDK directly
 * and registered as the `cosine_sim` SQL function on each backend.
 */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new MnemoError(
      'EMBEDDING_DIM_MISMATCH',
      `cosine_sim: vector dims differ (${a.length} vs ${b.length})`,
    );
  }
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    // SAFETY: bounds-checked by the loop.
    const ai = a[i] as number;
    const bi = b[i] as number;
    dot += ai * bi;
    magA += ai * ai;
    magB += bi * bi;
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

/** Anything that exposes the right shape to register a SQL function. */
export interface CosineSimRegistrant {
  registerFunction(
    name: string,
    arity: number,
    impl: (...args: readonly unknown[]) => unknown,
  ): void;
}

/**
 * Register the `cosine_sim(a BLOB, b BLOB) → REAL` SQL function on a backend
 * (or on any object that exposes a compatible `registerFunction` method, like
 * `MnemoDatabase` itself).
 *
 * The function reads its two arguments as raw little-endian Float32 sequences
 * (no dimension prefix — the SDK enforces a single `embedding_dim` per file).
 *
 * @internal — called once per database open by the SDK.
 */
export function registerCosineSim(target: CosineSimRegistrant, dim: number): void {
  target.registerFunction('cosine_sim', 2, (rawA, rawB) => {
    if (rawA === null || rawB === null) return null;
    const a = unpackEmbedding(toUint8(rawA), dim);
    const b = unpackEmbedding(toUint8(rawB), dim);
    return cosineSimilarity(a, b);
  });
}

function toUint8(v: unknown): Uint8Array {
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(v)) {
    // Node Buffer is a Uint8Array subclass but we want a plain view for safety.
    return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  }
  throw new MnemoError('SQL_ERROR', `cosine_sim received non-bytes argument: ${typeof v}`);
}

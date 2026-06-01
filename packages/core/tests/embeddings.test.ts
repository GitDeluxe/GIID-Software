import { describe, expect, it } from 'vitest';
import {
  MnemoError,
  cosineSimilarity,
  isMnemoError,
  packEmbedding,
  unpackEmbedding,
} from '../src/index.node.js';

describe('packEmbedding / unpackEmbedding', () => {
  it('round-trips a Float32Array', () => {
    const v = new Float32Array([0.1, -0.2, 3.14, 42, -0.0001]);
    const packed = packEmbedding(v);
    expect(packed.byteLength).toBe(v.length * 4);
    const restored = unpackEmbedding(packed, v.length);
    for (let i = 0; i < v.length; i++) {
      expect(restored[i]).toBeCloseTo(v[i] as number, 6);
    }
  });

  it('throws EMBEDDING_DIM_MISMATCH on bad blob size', () => {
    const blob = new Uint8Array(10);
    try {
      unpackEmbedding(blob, 768);
      throw new Error('expected throw');
    } catch (err) {
      expect(isMnemoError(err, 'EMBEDDING_DIM_MISMATCH')).toBe(true);
    }
  });
});

describe('cosineSimilarity', () => {
  it('returns 1 for identical vectors', () => {
    const v = new Float32Array([1, 2, 3]);
    expect(cosineSimilarity(v, v)).toBeCloseTo(1, 6);
  });

  it('returns 0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0]);
    const b = new Float32Array([0, 1]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(0, 6);
  });

  it('returns -1 for opposite vectors', () => {
    const a = new Float32Array([1, 2, 3]);
    const b = new Float32Array([-1, -2, -3]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(-1, 6);
  });

  it('returns 0 when either vector is zero', () => {
    const z = new Float32Array([0, 0, 0]);
    const v = new Float32Array([1, 2, 3]);
    expect(cosineSimilarity(z, v)).toBe(0);
    expect(cosineSimilarity(v, z)).toBe(0);
  });

  it('throws when dimensions differ', () => {
    const a = new Float32Array([1, 2]);
    const b = new Float32Array([1, 2, 3]);
    expect(() => cosineSimilarity(a, b)).toThrowError(MnemoError);
  });
});

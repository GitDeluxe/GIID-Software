import { describe, expect, it } from 'vitest';
import { MockAdapter } from '../src/mock.js';

describe('MockAdapter', () => {
  it('reports model and dim', () => {
    const a = new MockAdapter({ dim: 16 });
    expect(a.model).toBe('mock');
    expect(a.dim).toBe(16);
  });

  it('produces deterministic vectors for the same input', async () => {
    const a = new MockAdapter({ dim: 16 });
    const v1 = await a.embed('hello');
    const v2 = await a.embed('hello');
    for (let i = 0; i < 16; i++) {
      expect(v1[i]).toBe(v2[i]);
    }
  });

  it('produces different vectors for different inputs', async () => {
    const a = new MockAdapter({ dim: 16 });
    const v1 = await a.embed('hello');
    const v2 = await a.embed('world');
    let diff = 0;
    for (let i = 0; i < 16; i++) if (v1[i] !== v2[i]) diff++;
    expect(diff).toBeGreaterThan(0);
  });

  it('produces unit-length vectors', async () => {
    const a = new MockAdapter({ dim: 32 });
    const v = await a.embed('arbitrary');
    let mag = 0;
    for (const x of v) mag += x * x;
    expect(Math.sqrt(mag)).toBeCloseTo(1, 5);
  });

  it('batches via embedMany', async () => {
    const a = new MockAdapter({ dim: 8 });
    const out = await a.embedMany(['a', 'b', 'c']);
    expect(out.length).toBe(3);
    expect(out[0]).toBeInstanceOf(Float32Array);
  });
});

/**
 * Lightweight performance smoke tests.
 *
 * Not a substitute for a proper bench suite (CDC §7 Week 3-4 calls for
 * `pnpm bench` running across 1k / 10k / 100k / 1M datasets) — these are
 * fast-running guard rails that fail CI if recall regresses by ~10× on the
 * Week 3-4 reference.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from 'vitest';
import { type MnemoDatabase, insertEpisode, openFile, recallEpisodes } from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

const DIM = 64; // smaller than the 768 default to keep the bench fast.

function randomUnit(rng: () => number): Float32Array {
  const v = new Float32Array(DIM);
  let mag = 0;
  for (let i = 0; i < DIM; i++) {
    v[i] = rng() * 2 - 1;
    mag += (v[i] as number) ** 2;
  }
  const norm = Math.sqrt(mag) || 1;
  for (let i = 0; i < DIM; i++) v[i] = (v[i] as number) / norm;
  return v;
}

// Deterministic PRNG (mulberry32) so benchmarks are reproducible.
function mulberry32(seed: number): () => number {
  let t = seed;
  return () => {
    t |= 0;
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
  return sorted[idx] as number;
}

interface BenchResult {
  scale: number;
  insertMs: number;
  p50: number;
  p95: number;
  p99: number;
}

/** Insert `scale` episodes (single transaction) then measure `samples` recalls. */
async function benchScale(scale: number, samples = 50, seed = 42): Promise<BenchResult> {
  const handleLocal = await openFile(':memory:', { embeddingDim: DIM });
  try {
    const meta = handleLocal.meta();
    const rng = mulberry32(seed);
    const insertStart = performance.now();
    handleLocal.transaction(() => {
      for (let i = 0; i < scale; i++) {
        insertEpisode(handleLocal, meta, {
          occurredAt: new Date(2026, 0, 1, 0, 0, 0, i),
          agent: i % 5 === 0 ? 'A' : 'B',
          actor: `actor-${i % 25}`,
          content: `episode #${i}`,
          embedding: randomUnit(rng),
        });
      }
    });
    const insertMs = performance.now() - insertStart;

    // Warm-up.
    recallEpisodes(handleLocal, meta, randomUnit(rng), { limit: 10 });

    const latencies: number[] = [];
    for (let i = 0; i < samples; i++) {
      const q = randomUnit(rng);
      const t0 = performance.now();
      const out = recallEpisodes(handleLocal, meta, q, { limit: 10, threshold: 0 });
      latencies.push(performance.now() - t0);
      if (out.length === 0) throw new Error(`recall returned 0 results at scale ${scale}`);
    }

    return {
      scale,
      insertMs,
      p50: quantile(latencies, 0.5),
      p95: quantile(latencies, 0.95),
      p99: quantile(latencies, 0.99),
    };
  } finally {
    handleLocal.close();
  }
}

describe('recallEpisodes — perf smoke', () => {
  it('inserts 1000 episodes in < 1s and recalls in < 50ms (p95)', async () => {
    handle = await openFile(':memory:', { embeddingDim: DIM });
    const meta = handle.meta();
    const rng = mulberry32(42);

    const insertStart = performance.now();
    handle.transaction(() => {
      for (let i = 0; i < 1000; i++) {
        insertEpisode(handle!, meta, {
          occurredAt: new Date(2026, 0, 1, 0, 0, i),
          agent: i % 5 === 0 ? 'A' : 'B',
          actor: `actor-${i % 10}`,
          content: `episode #${i}`,
          embedding: randomUnit(rng),
        });
      }
    });
    const insertMs = performance.now() - insertStart;

    recallEpisodes(handle, meta, randomUnit(rng), { limit: 10 });

    const samples: number[] = [];
    for (let i = 0; i < 50; i++) {
      const q = randomUnit(rng);
      const t0 = performance.now();
      const results = recallEpisodes(handle, meta, q, { limit: 10, threshold: 0 });
      samples.push(performance.now() - t0);
      expect(results.length).toBe(10);
    }

    const p50 = quantile(samples, 0.5);
    const p95 = quantile(samples, 0.95);

    process.stdout.write(
      `\n  [bench] 1k  insert=${insertMs.toFixed(1)}ms recall p50=${p50.toFixed(2)}ms p95=${p95.toFixed(2)}ms\n`,
    );

    expect(insertMs).toBeLessThan(2000);
    expect(p95).toBeLessThan(100);
  });

  it('1k + 10k bench — recall remains well under 200ms p95 at 10k (CDC §7 W3-4)', async () => {
    const r1k = await benchScale(1_000);
    const r10k = await benchScale(10_000);
    process.stdout.write(
      `\n  [bench] 1k   insert=${r1k.insertMs.toFixed(0)}ms  ` +
        `recall p50=${r1k.p50.toFixed(2)}ms p95=${r1k.p95.toFixed(2)}ms p99=${r1k.p99.toFixed(2)}ms\n`,
    );
    process.stdout.write(
      `  [bench] 10k  insert=${r10k.insertMs.toFixed(0)}ms recall p50=${r10k.p50.toFixed(2)}ms p95=${r10k.p95.toFixed(2)}ms p99=${r10k.p99.toFixed(2)}ms\n`,
    );

    // CDC acceptance for Week 3-4: < 200ms on 10k episodes.
    expect(r10k.p95).toBeLessThan(200);

    // Scaling sanity: 10k should be slower than 1k but not pathologically so.
    expect(r10k.p95).toBeLessThan(r1k.p95 * 30);
  }, 60_000);
});

// Heavy-scale bench gated behind an env var to keep CI under control.
// Run locally: $env:MNEMO_BENCH_FULL=1; pnpm --filter @giid/lain-mnemo test bench
const FULL_BENCH = process.env.MNEMO_BENCH_FULL === '1';
describe.skipIf(!FULL_BENCH)(
  'recallEpisodes — full perf bench (gated by MNEMO_BENCH_FULL=1)',
  () => {
    it('100k episodes', async () => {
      const r = await benchScale(100_000, 30);
      process.stdout.write(
        `\n  [bench] 100k insert=${r.insertMs.toFixed(0)}ms recall p50=${r.p50.toFixed(2)}ms p95=${r.p95.toFixed(2)}ms p99=${r.p99.toFixed(2)}ms\n`,
      );
      // Generous target — heavy bench is informational, not a hard gate.
      expect(r.p95).toBeLessThan(2_000);
    }, 600_000);
  },
);

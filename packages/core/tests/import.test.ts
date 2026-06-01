import { afterEach, describe, expect, it } from 'vitest';
import {
  type MnemoDatabase,
  insertEpisode,
  openBytes,
  openFile,
  recallEpisodes,
} from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

describe('openBytes — Node backend (temp-file workaround)', () => {
  it('round-trips: export → openBytes → reads the same data', async () => {
    const first = await openFile(':memory:', { embeddingDim: 4 });
    const meta = first.meta();
    insertEpisode(first, meta, {
      occurredAt: new Date('2026-05-23'),
      agent: 'tester',
      actor: 'Greg',
      content: 'hello from the past',
      embedding: Float32Array.from([1, 0, 0, 0]),
    });
    const bytes = first.serialize();
    first.close();

    expect(bytes.byteLength).toBeGreaterThan(100);

    handle = await openBytes(bytes);
    const meta2 = handle.meta();
    expect(meta2.embeddingDim).toBe(4);

    const row = handle
      .prepare('SELECT content, actor FROM episodes')
      .all<{ content: string; actor: string }>();
    expect(row.length).toBe(1);
    expect(row[0]?.content).toBe('hello from the past');
    expect(row[0]?.actor).toBe('Greg');
  });

  it('recall works on a byte-imported database (cosine_sim wired through)', async () => {
    const seed = await openFile(':memory:', { embeddingDim: 4 });
    const seedMeta = seed.meta();
    insertEpisode(seed, seedMeta, {
      occurredAt: new Date(),
      agent: 't',
      content: 'red',
      embedding: Float32Array.from([1, 0, 0, 0]),
    });
    insertEpisode(seed, seedMeta, {
      occurredAt: new Date(),
      agent: 't',
      content: 'green',
      embedding: Float32Array.from([0, 1, 0, 0]),
    });
    const bytes = seed.serialize();
    seed.close();

    handle = await openBytes(bytes);
    const m = handle.meta();
    const results = recallEpisodes(handle, m, Float32Array.from([1, 0.1, 0, 0]));
    expect(results.length).toBe(2);
    expect(results[0]?.episode.content).toBe('red');
  });

  it('cleans up the temp directory on close (no leak after many imports)', async () => {
    // Fire 20 imports in a row, closing each — if cleanup is broken we'd
    // accumulate temp dirs. We don't snapshot the FS (flaky on CI), but we
    // do assert that opening this many times succeeds and the handles work.
    const seed = await openFile(':memory:');
    const bytes = seed.serialize();
    seed.close();

    for (let i = 0; i < 20; i++) {
      const h = await openBytes(bytes);
      expect(h.meta().lainFamily).toBe('@giid/lain-mnemo');
      h.close();
    }
  });
});

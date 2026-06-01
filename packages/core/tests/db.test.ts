import { afterEach, describe, expect, it } from 'vitest';
import { type MnemoDatabase, openFile } from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

describe('MnemoDatabase — Node backend', () => {
  it('opens a fresh :memory: database with the canonical schema', async () => {
    handle = await openFile(':memory:');
    const tables = handle
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all<{ name: string }>()
      .map((r) => r.name);

    expect(tables).toEqual(
      expect.arrayContaining([
        'contradictions',
        'entities',
        'episodes',
        'facts',
        'mnemo_meta',
        'provenance',
      ]),
    );
  });

  it('creates the canonical views', async () => {
    handle = await openFile(':memory:');
    const views = handle
      .prepare("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name")
      .all<{ name: string }>()
      .map((r) => r.name);

    expect(views).toEqual(['v_active_facts', 'v_fact_with_provenance', 'v_recent_episodes']);
  });

  it('reports the backend kind for telemetry', async () => {
    handle = await openFile(':memory:');
    expect(handle.backendKind()).toBe('better-sqlite3');
  });

  it('registers cosine_sim and computes similarity over BLOB embeddings', async () => {
    handle = await openFile(':memory:', { embeddingDim: 4 });

    const a = new Float32Array([1, 0, 0, 0]);
    const b = new Float32Array([1, 0, 0, 0]);
    const c = new Float32Array([0, 1, 0, 0]);

    const aBytes = new Uint8Array(a.buffer);
    const bBytes = new Uint8Array(b.buffer);
    const cBytes = new Uint8Array(c.buffer);

    const sameRow = handle
      .prepare('SELECT cosine_sim(?, ?) AS sim')
      .get<{ sim: number }>(aBytes, bBytes);
    const orthoRow = handle
      .prepare('SELECT cosine_sim(?, ?) AS sim')
      .get<{ sim: number }>(aBytes, cBytes);

    expect(sameRow?.sim).toBeCloseTo(1, 6);
    expect(orthoRow?.sim).toBeCloseTo(0, 6);
  });

  it('rolls back the transaction on throw', async () => {
    handle = await openFile(':memory:');

    expect(() =>
      handle?.transaction(() => {
        handle
          ?.prepare("INSERT INTO entities (uuid, name, kind) VALUES ('aaaa', 'Test', 'person')")
          .run();
        throw new Error('forced abort');
      }),
    ).toThrow('forced abort');

    const row = handle.prepare('SELECT COUNT(*) AS n FROM entities').get<{ n: number }>();
    expect(row?.n).toBe(0);
  });

  it('is idempotent on double close', async () => {
    handle = await openFile(':memory:');
    handle.close();
    expect(() => handle?.close()).not.toThrow();
  });
});

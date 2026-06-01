import { afterEach, describe, expect, it } from 'vitest';
import {
  type MnemoDatabase,
  countEpisodes,
  getEpisode,
  insertEpisode,
  listEpisodes,
  openFile,
  packEmbedding,
  unpackEmbedding,
} from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

const DIM = 8;

async function freshDb(): Promise<MnemoDatabase> {
  const db = await openFile(':memory:', { embeddingDim: DIM });
  return db;
}

function vec(seed: number): Float32Array {
  const v = new Float32Array(DIM);
  for (let i = 0; i < DIM; i++) v[i] = Math.sin(seed + i);
  return v;
}

describe('episodes CRUD', () => {
  it('inserts an episode without embedding', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const uuid = insertEpisode(handle, meta, {
      occurredAt: new Date('2026-05-23T10:00:00Z'),
      agent: 'tester',
      content: 'hello world',
    });
    const row = getEpisode(handle, uuid);
    expect(row?.content).toBe('hello world');
    expect(row?.embedding).toBeNull();
    expect(row?.confidence).toBe(1);
  });

  it('inserts an episode with embedding round-tripping the BLOB', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const embedding = vec(42);
    const uuid = insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 'tester',
      content: 'with vector',
      embedding,
    });
    const row = getEpisode(handle, uuid);
    expect(row?.embedding).toBeInstanceOf(Uint8Array);
    const restored = unpackEmbedding(row?.embedding as Uint8Array, DIM);
    for (let i = 0; i < DIM; i++) {
      expect(restored[i]).toBeCloseTo(embedding[i] as number, 5);
    }
  });

  it('rejects embedding of wrong dimension', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    expect(() =>
      insertEpisode(handle!, meta, {
        occurredAt: new Date(),
        agent: 'tester',
        content: 'x',
        embedding: new Float32Array(DIM + 1),
      }),
    ).toThrow(/dim/);
  });

  it('rejects empty content', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    expect(() =>
      insertEpisode(handle!, meta, { occurredAt: new Date(), agent: 'tester', content: '' }),
    ).toThrow(/non-empty/);
  });

  it('rejects out-of-range confidence', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    expect(() =>
      insertEpisode(handle!, meta, {
        occurredAt: new Date(),
        agent: 'tester',
        content: 'x',
        confidence: 1.5,
      }),
    ).toThrow(/confidence/);
  });

  it('lists with actor/agent filters and pagination', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    for (let i = 0; i < 5; i++) {
      insertEpisode(handle, meta, {
        occurredAt: new Date(`2026-01-0${i + 1}T00:00:00Z`),
        agent: i % 2 === 0 ? 'A' : 'B',
        actor: 'Greg',
        content: `episode ${i}`,
      });
    }

    expect(countEpisodes(handle, { actor: 'Greg' })).toBe(5);
    expect(listEpisodes(handle, { agent: 'A' }).length).toBe(3);
    expect(listEpisodes(handle, { agent: 'B' }).length).toBe(2);
    expect(listEpisodes(handle, { since: '2026-01-03', actor: 'Greg' }).length).toBe(3);
    expect(listEpisodes(handle, { limit: 2 }).length).toBe(2);
  });

  it('orders desc by default, asc on request', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    insertEpisode(handle, meta, {
      occurredAt: new Date('2026-01-01'),
      agent: 'a',
      content: 'older',
    });
    insertEpisode(handle, meta, {
      occurredAt: new Date('2026-02-01'),
      agent: 'a',
      content: 'newer',
    });
    const desc = listEpisodes(handle).map((r) => r.content);
    const asc = listEpisodes(handle, { order: 'asc' }).map((r) => r.content);
    expect(desc).toEqual(['newer', 'older']);
    expect(asc).toEqual(['older', 'newer']);
  });

  it('persists metadata as JSON and source_ref', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const uuid = insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 'a',
      content: 'x',
      sourceRef: 'chat-42',
      metadata: { tags: ['lain', 'mnemo'], score: 0.9 },
    });
    const row = getEpisode(handle, uuid);
    expect(row?.source_ref).toBe('chat-42');
    expect(JSON.parse(row?.metadata ?? '{}')).toEqual({ tags: ['lain', 'mnemo'], score: 0.9 });
  });

  it('packEmbedding round-trip preserves bytes', async () => {
    handle = await freshDb();
    const v = vec(1);
    const blob = packEmbedding(v);
    expect(blob.byteLength).toBe(DIM * 4);
    const restored = unpackEmbedding(blob, DIM);
    for (let i = 0; i < DIM; i++) {
      expect(restored[i]).toBeCloseTo(v[i] as number, 6);
    }
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import {
  type MnemoDatabase,
  insertEpisode,
  insertFact,
  openFile,
  recallEpisodes,
  recallFacts,
  upsertEntity,
} from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

const DIM = 4;

async function freshDb(): Promise<MnemoDatabase> {
  return openFile(':memory:', { embeddingDim: DIM });
}

function unit(...values: number[]): Float32Array {
  const v = Float32Array.from(values);
  let mag = 0;
  for (const x of v) mag += x * x;
  const n = Math.sqrt(mag) || 1;
  for (let i = 0; i < v.length; i++) v[i] = (v[i] as number) / n;
  return v;
}

describe('recallEpisodes', () => {
  it('orders by cosine similarity, descending', async () => {
    handle = await freshDb();
    const meta = handle.meta();

    insertEpisode(handle, meta, {
      occurredAt: new Date('2026-01-01'),
      agent: 't',
      content: 'red',
      embedding: unit(1, 0, 0, 0),
    });
    insertEpisode(handle, meta, {
      occurredAt: new Date('2026-01-02'),
      agent: 't',
      content: 'green',
      embedding: unit(0, 1, 0, 0),
    });
    insertEpisode(handle, meta, {
      occurredAt: new Date('2026-01-03'),
      agent: 't',
      content: 'blue',
      embedding: unit(0, 0, 1, 0),
    });

    const results = recallEpisodes(handle, meta, unit(1, 0.1, 0, 0));
    expect(results.length).toBe(3);
    expect(results[0]?.episode.content).toBe('red');
    expect(results[1]?.episode.content).toBe('green');
    expect(results[0]?.similarity).toBeGreaterThan(results[1]?.similarity ?? 1);
  });

  it('respects threshold', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 't',
      content: 'aligned',
      embedding: unit(1, 0, 0, 0),
    });
    insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 't',
      content: 'orthogonal',
      embedding: unit(0, 1, 0, 0),
    });

    const high = recallEpisodes(handle, meta, unit(1, 0, 0, 0), { threshold: 0.5 });
    expect(high.length).toBe(1);
    expect(high[0]?.episode.content).toBe('aligned');
  });

  it('respects limit', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    for (let i = 0; i < 5; i++) {
      insertEpisode(handle, meta, {
        occurredAt: new Date(`2026-01-0${i + 1}`),
        agent: 't',
        content: `e${i}`,
        embedding: unit(1, i * 0.1, 0, 0),
      });
    }
    const results = recallEpisodes(handle, meta, unit(1, 0, 0, 0), { limit: 2 });
    expect(results.length).toBe(2);
  });

  it('filters by actor/agent', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 'A',
      actor: 'Greg',
      content: 'x',
      embedding: unit(1, 0, 0, 0),
    });
    insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 'B',
      actor: 'Geny',
      content: 'y',
      embedding: unit(1, 0, 0, 0),
    });

    const r1 = recallEpisodes(handle, meta, unit(1, 0, 0, 0), { filter: { agent: 'A' } });
    expect(r1.map((r) => r.episode.content)).toEqual(['x']);

    const r2 = recallEpisodes(handle, meta, unit(1, 0, 0, 0), { filter: { actor: 'Geny' } });
    expect(r2.map((r) => r.episode.content)).toEqual(['y']);
  });

  it('skips episodes without embedding', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 't',
      content: 'no-embed',
    });
    insertEpisode(handle, meta, {
      occurredAt: new Date(),
      agent: 't',
      content: 'with-embed',
      embedding: unit(1, 0, 0, 0),
    });
    const results = recallEpisodes(handle, meta, unit(1, 0, 0, 0));
    expect(results.length).toBe(1);
    expect(results[0]?.episode.content).toBe('with-embed');
  });

  it('rejects wrong-dim query embedding', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    expect(() => recallEpisodes(handle!, meta, new Float32Array(DIM + 1))).toThrow(/dim/);
  });
});

describe('recallFacts', () => {
  it('returns facts ordered by similarity, filterable by entity', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg', kind: 'person' });
    const geny = upsertEntity(handle, { name: 'Geny', kind: 'person' });

    insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'lives_in',
      value: 'Saint-Maurice',
      valueEmbedding: unit(1, 0, 0, 0),
      agent: 't',
    });
    insertFact(handle, meta, {
      entityId: geny.id,
      predicate: 'lives_in',
      value: 'Paris',
      valueEmbedding: unit(0, 1, 0, 0),
      agent: 't',
    });

    const all = recallFacts(handle, meta, unit(1, 0.1, 0, 0));
    expect(all.length).toBe(2);

    const onlyGreg = recallFacts(handle, meta, unit(1, 0.1, 0, 0), {
      filter: { entity: 'Greg' },
    });
    expect(onlyGreg.length).toBe(1);
    expect(onlyGreg[0]?.fact.value).toBe('Saint-Maurice');
  });
});

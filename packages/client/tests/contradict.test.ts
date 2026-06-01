import { MockAdapter } from '@giid/lain-mnemo-embeddings/mock';
import { afterEach, describe, expect, it } from 'vitest';
import { Mnemo } from '../src/index.js';

let memory: Mnemo | null = null;
afterEach(async () => {
  await memory?.close();
  memory = null;
});

const open = (): Promise<Mnemo> =>
  Mnemo.open(':memory:', { agent: 't', embeddings: new MockAdapter({ dim: 8 }) });

describe('Mnemo.contradict / purge / history / import', () => {
  it('contradict() flips the losing fact and lists contradictions', async () => {
    memory = await open();
    const r1 = await memory.remember({
      content: 'Greg lives in Paris',
      extract: { entity: 'Greg', predicate: 'lives_in', value: 'Paris' },
    });
    const r2 = await memory.remember({
      content: 'Greg lives in Saint-Maurice',
      extract: { entity: 'Greg', predicate: 'lives_in', value: 'Saint-Maurice' },
    });

    const id = memory.contradict(r1.factUuid!, r2.factUuid!, {
      resolution: 'b_wins',
      notes: 'B is the recent one',
    });
    expect(id).toBeGreaterThan(0);

    expect(memory.fact(r1.factUuid!)?.row.status).toBe('contradicted');
    expect(memory.fact(r2.factUuid!)?.row.status).toBe('active');

    expect(memory.contradictions().length).toBe(1);
    expect(memory.contradictions({ unresolvedOnly: true }).length).toBe(0);

    expect(memory.contradictionsFor(r1.factUuid!).length).toBe(1);
  });

  it('purge() removes the fact and its provenance', async () => {
    memory = await open();
    const r = await memory.remember({
      content: 'X',
      extract: { entity: 'E', predicate: 'p', value: 'v' },
    });
    const factId = memory.fact(r.factUuid!)?.row.id ?? -1;
    expect(memory.fact(r.factUuid!)?.provenance().length).toBeGreaterThan(0);

    memory.purge(r.factUuid!);

    expect(memory.fact(r.factUuid!)).toBeUndefined();
    // provenance is cascaded; verify via raw SQL
    const raw = memory.unsafeRawDatabase();
    const cnt = raw
      .prepare('SELECT COUNT(*) AS n FROM provenance WHERE fact_id = ?')
      .get<{ n: number }>(factId);
    expect(cnt?.n).toBe(0);
  });

  it('fact.history() returns [self] for a freshly-inserted fact', async () => {
    memory = await open();
    const r = await memory.remember({
      content: 'X',
      extract: { entity: 'E', predicate: 'p', value: 'v' },
    });
    const history = memory.fact(r.factUuid!)?.history() ?? [];
    expect(history.length).toBe(1);
    expect(history[0]?.uuid).toBe(r.factUuid!);
  });

  it('Mnemo.import() reopens an exported file via the static factory', async () => {
    memory = await open();
    await memory.remember({ content: 'something memorable', actor: 'Greg' });
    const bytes = memory.export();
    await memory.close();
    memory = null;

    const reopened = await Mnemo.import(bytes, {
      agent: 'importer',
      embeddings: new MockAdapter({ dim: 8 }),
    });
    try {
      expect(reopened.episodes().length).toBe(1);
      expect(reopened.episodes()[0]?.content).toBe('something memorable');
    } finally {
      await reopened.close();
    }
  });

  it('Mnemo.import() rejects when adapter dim mismatches the file', async () => {
    memory = await open();
    const bytes = memory.export();
    await memory.close();
    memory = null;

    await expect(
      Mnemo.import(bytes, {
        agent: 'i',
        embeddings: new MockAdapter({ dim: 16 }), // file is dim 8
      }),
    ).rejects.toThrow(/EMBEDDING_DIM_MISMATCH|dim/);
  });
});

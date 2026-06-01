import { MockAdapter } from '@giid/lain-mnemo-embeddings/mock';
import { afterEach, describe, expect, it } from 'vitest';
import { Mnemo } from '../src/index.js';

let memory: Mnemo | null = null;
afterEach(async () => {
  await memory?.close();
  memory = null;
});

const DIM = 16;
const adapter = (): MockAdapter => new MockAdapter({ dim: DIM });

describe('Mnemo client — integration', () => {
  it('opens an in-memory database with an embedding adapter', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });
    const meta = memory.describe();
    expect(meta.embeddingDim).toBe(DIM);
    expect(meta.embeddingModel).toBe('mock');
  });

  it('rejects opening when adapter dim mismatches file', async () => {
    memory = await Mnemo.open(':memory:', { agent: 't', embeddings: adapter() });
    const bytes = memory.export();
    await memory.close();
    memory = null;
    // We can't reopen-from-bytes in Node v0; assert via a new mismatching adapter
    // against a fresh DB instead.
    expect(bytes.byteLength).toBeGreaterThan(0);

    await expect(
      Mnemo.open(':memory:', {
        agent: 't',
        embeddings: new MockAdapter({ dim: DIM + 8 }),
        embeddingDim: DIM, // pin file to DIM, adapter is DIM+8 → mismatch
      }),
    ).rejects.toThrow(/EMBEDDING_DIM_MISMATCH|dim/);
  });

  it('remember() inserts an episode with an auto-computed embedding', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });
    const r = await memory.remember({ content: 'Greg likes coffee', actor: 'Greg' });
    expect(r.episodeUuid).toMatch(/^[0-9a-f-]{36}$/i);

    const episodes = memory.episodes();
    expect(episodes.length).toBe(1);
    expect(episodes[0]?.embedding).toBeInstanceOf(Uint8Array);
    expect(episodes[0]?.actor).toBe('Greg');
  });

  it('remember() with extract upserts entity + creates fact + logs provenance', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });

    const r = await memory.remember({
      content: 'Greg lives in Saint-Maurice (chat msg)',
      actor: 'Greg',
      extract: {
        entity: 'Greg',
        entityKind: 'person',
        predicate: 'lives_in',
        value: 'Saint-Maurice',
      },
    });

    expect(r.entityUuid).toBeDefined();
    expect(r.factUuid).toBeDefined();

    const fact = memory.fact(r.factUuid!);
    expect(fact?.row.predicate).toBe('lives_in');
    expect(fact?.row.value).toBe('Saint-Maurice');

    const prov = fact?.provenance() ?? [];
    expect(prov.length).toBe(1);
    expect(prov[0]?.operation).toBe('create');
    expect(prov[0]?.episode_id).not.toBeNull();
  });

  it('recall() returns deterministically-ranked results with the mock adapter', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });

    await memory.remember({ content: 'coffee espresso strong', actor: 'Greg' });
    await memory.remember({ content: 'tea green soothing', actor: 'Greg' });
    await memory.remember({ content: 'rock concert loud', actor: 'Greg' });

    const top = await memory.recall('coffee espresso strong', { limit: 1 });
    expect(top.length).toBe(1);
    expect(top[0]?.kind).toBe('episode');
    if (top[0]?.kind === 'episode') {
      expect(top[0].episode.content).toBe('coffee espresso strong');
      expect(top[0].similarity).toBeCloseTo(1, 4);
    }
  });

  it('recall(filter.actor) restricts results', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });
    await memory.remember({ content: 'one', actor: 'Greg' });
    await memory.remember({ content: 'two', actor: 'Geny' });
    const r = await memory.recall('one', { filter: { actor: 'Geny' } });
    expect(r.every((x) => x.kind === 'episode' && x.episode.actor === 'Geny')).toBe(true);
  });

  it('entity().facts() and entity().episodes() work', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });
    await memory.remember({
      content: 'g lives in SM',
      actor: 'Greg',
      extract: { entity: 'Greg', predicate: 'lives_in', value: 'Saint-Maurice' },
    });
    await memory.remember({ content: 'unrelated thought', actor: 'Greg' });

    const greg = memory.entity('Greg', 'concept');
    // Note: 'Greg' was previously inserted with kind='concept' (the default),
    // because remember.extract didn't specify entityKind. The handle here
    // matches the same entity.
    expect(greg.name).toBe('Greg');

    const facts = greg.facts();
    expect(facts.length).toBe(1);
    expect(facts[0]?.value).toBe('Saint-Maurice');

    const episodes = greg.episodes();
    expect(episodes.length).toBe(2);
  });

  it('forget() marks a fact as forgotten without losing provenance', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });
    const r = await memory.remember({
      content: 'X',
      extract: { entity: 'E', predicate: 'p', value: 'v' },
    });
    memory.forget(r.factUuid!, { reason: 'user-requested' });
    const fact = memory.fact(r.factUuid!);
    expect(fact?.row.status).toBe('forgotten');
    expect(fact?.provenance().map((p) => p.operation)).toEqual(['create', 'forget']);
  });

  it('rejects empty content / empty query', async () => {
    memory = await Mnemo.open(':memory:', { agent: 'tester', embeddings: adapter() });
    await expect(memory.remember({ content: '' })).rejects.toThrow(/non-empty/);
    await expect(memory.recall('')).rejects.toThrow(/non-empty/);
  });
});

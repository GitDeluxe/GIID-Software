import { afterEach, describe, expect, it } from 'vitest';
import {
  type MnemoDatabase,
  forgetFact,
  getFact,
  getProvenance,
  insertFact,
  listFactsByEntity,
  openFile,
  retireFact,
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

describe('facts CRUD', () => {
  it('inserts a fact and logs a create provenance row', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg', kind: 'person' });
    const uuid = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'lives_in',
      value: 'Saint-Maurice',
      agent: 'claude-code',
    });

    const fact = getFact(handle, uuid);
    expect(fact?.status).toBe('active');
    expect(fact?.support_count).toBe(1);
    expect(fact?.predicate).toBe('lives_in');
    expect(fact?.value).toBe('Saint-Maurice');

    const prov = getProvenance(handle, fact?.id ?? 0);
    expect(prov.length).toBe(1);
    expect(prov[0]?.operation).toBe('create');
    expect(prov[0]?.agent).toBe('claude-code');
  });

  it('reinforces on duplicate insert: same uuid, bumped support, new provenance', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg', kind: 'person' });

    const uuid1 = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'lives_in',
      value: 'Saint-Maurice',
      agent: 'a1',
    });
    const uuid2 = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'lives_in',
      value: 'Saint-Maurice',
      agent: 'a2',
    });

    expect(uuid1).toBe(uuid2);
    const fact = getFact(handle, uuid1);
    expect(fact?.support_count).toBe(2);

    const prov = getProvenance(handle, fact?.id ?? 0);
    expect(prov.length).toBe(2);
    expect(prov.map((p) => p.operation)).toEqual(['create', 'reinforce']);
    expect(prov.map((p) => p.agent)).toEqual(['a1', 'a2']);
  });

  it('treats different values as different facts', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg' });
    const a = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'prefers',
      value: 'coffee',
      agent: 't',
    });
    const b = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'prefers',
      value: 'tea',
      agent: 't',
    });
    expect(a).not.toBe(b);
    expect(listFactsByEntity(handle, greg.id).length).toBe(2);
  });

  it('filters by predicate and status', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg' });
    const a = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'lives_in',
      value: 'Paris',
      agent: 't',
    });
    const b = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'prefers',
      value: 'coffee',
      agent: 't',
    });
    forgetFact(handle, b, 'user');

    expect(listFactsByEntity(handle, greg.id).length).toBe(1);
    expect(listFactsByEntity(handle, greg.id, { predicate: 'lives_in' }).length).toBe(1);
    expect(listFactsByEntity(handle, greg.id, { status: '*' }).length).toBe(2);
    expect(listFactsByEntity(handle, greg.id, { status: 'forgotten' }).length).toBe(1);

    expect(getFact(handle, a)?.status).toBe('active');
    expect(getFact(handle, b)?.status).toBe('forgotten');
  });

  it('retire is idempotent and logs provenance', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg' });
    const uuid = insertFact(handle, meta, {
      entityId: greg.id,
      predicate: 'p',
      value: 'v',
      agent: 't',
    });
    retireFact(handle, uuid, 'me', 'stale');
    retireFact(handle, uuid, 'me'); // idempotent
    const fact = getFact(handle, uuid);
    expect(fact?.status).toBe('retired');
    const prov = getProvenance(handle, fact?.id ?? 0);
    expect(prov.map((p) => p.operation)).toEqual(['create', 'retire']);
  });

  it('rejects unknown fact uuid for retire/forget', async () => {
    handle = await freshDb();
    expect(() => retireFact(handle!, 'nope-uuid' as unknown as never, 'me')).toThrow();
  });

  it('embedding dim mismatch is rejected', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const greg = upsertEntity(handle, { name: 'Greg' });
    expect(() =>
      insertFact(handle!, meta, {
        entityId: greg.id,
        predicate: 'p',
        value: 'v',
        agent: 't',
        valueEmbedding: new Float32Array(DIM + 1),
      }),
    ).toThrow(/dim/);
  });
});

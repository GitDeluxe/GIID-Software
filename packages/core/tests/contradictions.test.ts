import { afterEach, describe, expect, it } from 'vitest';
import {
  type FactUuid,
  type MnemoDatabase,
  getContradictionsForFact,
  getFact,
  getFactHistory,
  getProvenance,
  insertContradiction,
  insertFact,
  listContradictions,
  openFile,
  purgeFact,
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

function seedTwoFacts(db: MnemoDatabase): { a: FactUuid; b: FactUuid } {
  const meta = db.meta();
  const greg = upsertEntity(db, { name: 'Greg', kind: 'person' });
  const a = insertFact(db, meta, {
    entityId: greg.id,
    predicate: 'lives_in',
    value: 'Paris',
    agent: 't',
  });
  const b = insertFact(db, meta, {
    entityId: greg.id,
    predicate: 'lives_in',
    value: 'Saint-Maurice',
    agent: 't',
  });
  return { a, b };
}

describe('contradictions', () => {
  it('a_wins flips B to contradicted and logs provenance on B', async () => {
    handle = await freshDb();
    const { a, b } = seedTwoFacts(handle);

    const id = insertContradiction(handle, {
      factA: a,
      factB: b,
      resolution: 'a_wins',
      resolvedBy: 'user',
      notes: 'B is stale',
    });
    expect(id).toBeGreaterThan(0);

    expect(getFact(handle, a)?.status).toBe('active');
    expect(getFact(handle, b)?.status).toBe('contradicted');

    const provA = getProvenance(handle, getFact(handle, a)?.id ?? -1);
    const provB = getProvenance(handle, getFact(handle, b)?.id ?? -1);
    expect(provA.map((p) => p.operation)).toEqual(['create']); // unchanged
    expect(provB.map((p) => p.operation)).toEqual(['create', 'contradict']);
    expect(provB.at(-1)?.notes).toBe('B is stale');
  });

  it('b_wins flips A to contradicted', async () => {
    handle = await freshDb();
    const { a, b } = seedTwoFacts(handle);
    insertContradiction(handle, { factA: a, factB: b, resolution: 'b_wins', resolvedBy: 'u' });
    expect(getFact(handle, a)?.status).toBe('contradicted');
    expect(getFact(handle, b)?.status).toBe('active');
  });

  it('both_valid leaves both untouched', async () => {
    handle = await freshDb();
    const { a, b } = seedTwoFacts(handle);
    insertContradiction(handle, { factA: a, factB: b, resolution: 'both_valid', resolvedBy: 'u' });
    expect(getFact(handle, a)?.status).toBe('active');
    expect(getFact(handle, b)?.status).toBe('active');
  });

  it('rejects self-contradiction', async () => {
    handle = await freshDb();
    const { a } = seedTwoFacts(handle);
    expect(() =>
      insertContradiction(handle!, { factA: a, factB: a, resolution: 'a_wins', resolvedBy: 'u' }),
    ).toThrow(/cannot contradict itself/);
  });

  it('rejects unknown fact uuid', async () => {
    handle = await freshDb();
    const { a } = seedTwoFacts(handle);
    expect(() =>
      insertContradiction(handle!, {
        factA: a,
        factB: '00000000-0000-7000-8000-000000000000' as unknown as FactUuid,
        resolution: 'a_wins',
        resolvedBy: 'u',
      }),
    ).toThrow(/not found/);
  });

  it('getContradictionsForFact returns rows where the fact appears on either side', async () => {
    handle = await freshDb();
    const { a, b } = seedTwoFacts(handle);
    insertContradiction(handle, { factA: a, factB: b, resolution: 'a_wins', resolvedBy: 'u' });
    expect(getContradictionsForFact(handle, a).length).toBe(1);
    expect(getContradictionsForFact(handle, b).length).toBe(1);
  });

  it('listContradictions unresolvedOnly filters correctly', async () => {
    handle = await freshDb();
    const meta = handle.meta();
    const e = upsertEntity(handle, { name: 'E', kind: 'concept' });
    const a = insertFact(handle, meta, { entityId: e.id, predicate: 'p', value: '1', agent: 't' });
    const b = insertFact(handle, meta, { entityId: e.id, predicate: 'p', value: '2', agent: 't' });
    const c = insertFact(handle, meta, { entityId: e.id, predicate: 'p', value: '3', agent: 't' });

    insertContradiction(handle, { factA: a, factB: b, resolution: 'a_wins', resolvedBy: 'u' });
    insertContradiction(handle, { factA: b, factB: c, resolution: 'unresolved', resolvedBy: 'u' });

    expect(listContradictions(handle).length).toBe(2);
    expect(listContradictions(handle, { unresolvedOnly: true }).length).toBe(1);
  });
});

describe('purgeFact', () => {
  it('removes the fact row and cascades its provenance', async () => {
    handle = await freshDb();
    const { a } = seedTwoFacts(handle);
    const factRow = getFact(handle, a);
    expect(factRow).toBeDefined();
    const factId = factRow?.id ?? -1;
    expect(getProvenance(handle, factId).length).toBeGreaterThan(0);

    purgeFact(handle, a);

    expect(getFact(handle, a)).toBeUndefined();
    expect(getProvenance(handle, factId).length).toBe(0);
  });

  it('throws on unknown uuid', async () => {
    handle = await freshDb();
    expect(() =>
      purgeFact(handle!, '00000000-0000-7000-8000-000000000000' as unknown as FactUuid),
    ).toThrow(/does not exist/);
  });
});

describe('getFactHistory', () => {
  it('returns [self] for a fact with no parent', async () => {
    handle = await freshDb();
    const { a } = seedTwoFacts(handle);
    const history = getFactHistory(handle, a);
    expect(history.length).toBe(1);
    expect(history[0]?.uuid).toBe(a);
  });

  it('walks the parent_id chain oldest-first when set', async () => {
    handle = await freshDb();
    const raw = handle;
    const meta = raw.meta();
    const e = upsertEntity(raw, { name: 'X', kind: 'concept' });

    // Manually insert two facts where revision 2's parent is revision 1.
    const u1 = insertFact(raw, meta, {
      entityId: e.id,
      predicate: 'p',
      value: 'v1',
      agent: 't',
    });
    const fact1 = getFact(raw, u1);
    // Manually insert a v2 with parent_id pointing at v1.
    raw
      .prepare(
        `INSERT INTO facts
           (uuid, entity_id, predicate, value, value_embedding,
            support_count, confidence, first_seen, last_seen, decay_score,
            status, revision, parent_id)
         VALUES (?, ?, ?, ?, NULL, 1, 1.0, strftime('%Y-%m-%dT%H:%M:%fZ','now'),
                 strftime('%Y-%m-%dT%H:%M:%fZ','now'), 1.0, 'active', 2, ?)`,
      )
      .run('01900000-0000-7000-8000-000000000001', e.id, 'p', 'v2', fact1?.id ?? null);

    const u2 = '01900000-0000-7000-8000-000000000001' as unknown as FactUuid;
    const history = getFactHistory(raw, u2);
    expect(history.length).toBe(2);
    expect(history[0]?.value).toBe('v1');
    expect(history[1]?.value).toBe('v2');
  });
});

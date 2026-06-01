import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ENTITY_KIND,
  type MnemoDatabase,
  getEntityByName,
  getEntityByUuid,
  listEntities,
  openFile,
  upsertEntity,
} from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

describe('entities CRUD', () => {
  it('upserts a fresh entity and returns a usable row', async () => {
    handle = await openFile(':memory:');
    const e = upsertEntity(handle, { name: 'Greg', kind: 'person' });
    expect(e.id).toBeGreaterThan(0);
    expect(e.uuid).toMatch(/^[0-9a-f-]{36}$/i);
    expect(e.name).toBe('Greg');
    expect(e.kind).toBe('person');
  });

  it('returns the same row on duplicate upsert (idempotent)', async () => {
    handle = await openFile(':memory:');
    const a = upsertEntity(handle, { name: 'Greg', kind: 'person' });
    const b = upsertEntity(handle, { name: 'Greg', kind: 'person' });
    expect(a.uuid).toBe(b.uuid);
    expect(a.id).toBe(b.id);
  });

  it('treats different kinds as different entities', async () => {
    handle = await openFile(':memory:');
    const person = upsertEntity(handle, { name: 'Saturn', kind: 'person' });
    const planet = upsertEntity(handle, { name: 'Saturn', kind: 'place' });
    expect(person.uuid).not.toBe(planet.uuid);
  });

  it('defaults to kind=concept when none supplied', async () => {
    handle = await openFile(':memory:');
    const e = upsertEntity(handle, { name: 'velocity' });
    expect(e.kind).toBe(DEFAULT_ENTITY_KIND);
    expect(e.kind).toBe('concept');
  });

  it('merges aliases additively on re-upsert', async () => {
    handle = await openFile(':memory:');
    upsertEntity(handle, { name: 'Greg', kind: 'person', aliases: ['greg', 'GL'] });
    const e = upsertEntity(handle, { name: 'Greg', kind: 'person', aliases: ['Grégory'] });
    const aliases = JSON.parse(e.aliases ?? '[]');
    expect(aliases.sort()).toEqual(['GL', 'Grégory', 'greg']);
  });

  it('looks up by name+kind', async () => {
    handle = await openFile(':memory:');
    const e = upsertEntity(handle, { name: 'Lain', kind: 'concept' });
    const found = getEntityByName(handle, 'Lain', 'concept');
    expect(found?.uuid).toBe(e.uuid);
    expect(getEntityByName(handle, 'Lain', 'person')).toBeUndefined();
  });

  it('looks up by UUID', async () => {
    handle = await openFile(':memory:');
    const e = upsertEntity(handle, { name: 'Mnemo' });
    expect(getEntityByUuid(handle, e.uuid)?.name).toBe('Mnemo');
  });

  it('lists with filter and pagination', async () => {
    handle = await openFile(':memory:');
    upsertEntity(handle, { name: 'Greg', kind: 'person' });
    upsertEntity(handle, { name: 'Geny', kind: 'person' });
    upsertEntity(handle, { name: 'Lain', kind: 'concept' });

    const people = listEntities(handle, { kind: 'person' });
    expect(people.map((r) => r.name).sort()).toEqual(['Geny', 'Greg']);

    const all = listEntities(handle);
    expect(all.length).toBe(3);
  });

  it('rejects empty name', async () => {
    handle = await openFile(':memory:');
    expect(() => upsertEntity(handle!, { name: '' })).toThrow();
  });
});

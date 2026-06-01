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

describe('memory.sql — tagged template', () => {
  it('runs a SELECT with no parameters', async () => {
    memory = await open();
    const rows = await memory.sql<{
      name: string;
    }>`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'entities'`;
    expect(rows.length).toBe(1);
    expect(rows[0]?.name).toBe('entities');
  });

  it('parameterises ${value} into a ? placeholder (no string concat)', async () => {
    memory = await open();
    await memory.remember({ content: 'foo', actor: 'Greg' });
    await memory.remember({ content: 'bar', actor: 'Geny' });

    const actor = 'Geny';
    const rows = await memory.sql<{ content: string }>`
      SELECT content FROM episodes WHERE actor = ${actor}
    `;
    expect(rows.map((r) => r.content)).toEqual(['bar']);
  });

  it('handles multiple ${values} in order', async () => {
    memory = await open();
    for (const c of ['a', 'b', 'c', 'd', 'e']) {
      await memory.remember({ content: c, actor: 'x' });
    }
    const minLen = 1;
    const limit = 3;
    const rows = await memory.sql<{ content: string }>`
      SELECT content FROM episodes WHERE length(content) >= ${minLen} ORDER BY content ASC LIMIT ${limit}
    `;
    expect(rows.map((r) => r.content)).toEqual(['a', 'b', 'c']);
  });

  it('would-be SQL injection is treated as literal data', async () => {
    memory = await open();
    await memory.remember({ content: 'safe', actor: 'Greg' });

    // If string concat were happening, this would drop the table.
    // With our template tag it is bound as a single literal value, so the
    // query returns no rows and the table survives.
    const malicious = "Greg' OR '1' = '1";
    const rows = await memory.sql<{ content: string }>`
      SELECT content FROM episodes WHERE actor = ${malicious}
    `;
    expect(rows.length).toBe(0);

    const stillThere = await memory.sql<{ n: number }>`SELECT COUNT(*) AS n FROM episodes`;
    expect(stillThere[0]?.n).toBe(1);
  });

  it('accepts INSERT/UPDATE and returns []', async () => {
    memory = await open();
    const out = await memory.sql`
      INSERT INTO entities (uuid, name, kind) VALUES (${'00000000-0000-7000-8000-000000000000'}, ${'X'}, ${'concept'})
    `;
    expect(out).toEqual([]);

    const check = await memory.sql<{
      n: number;
    }>`SELECT COUNT(*) AS n FROM entities WHERE name = ${'X'}`;
    expect(check[0]?.n).toBe(1);
  });

  it('supports WITH … SELECT CTEs', async () => {
    memory = await open();
    for (const c of ['x', 'y', 'z']) {
      await memory.remember({ content: c });
    }
    const rows = await memory.sql<{ n: number }>`
      WITH counts AS (SELECT COUNT(*) AS n FROM episodes)
      SELECT n FROM counts
    `;
    expect(rows[0]?.n).toBe(3);
  });

  it('rejects calling sql() like a function', async () => {
    memory = await open();
    // @ts-expect-error — runtime check, not a TS-allowed call shape.
    await expect(memory.sql('SELECT 1')).rejects.toThrow(/tagged template/);
  });

  it('supports null bindings', async () => {
    memory = await open();
    await memory.remember({ content: 'no-actor' }); // actor is null
    await memory.remember({ content: 'has-actor', actor: 'Greg' });

    // `actor IS ?` with ? bound to NULL is equivalent to `actor IS NULL`.
    const nullRows = await memory.sql<{ content: string }>`
      SELECT content FROM episodes WHERE actor IS ${null}
    `;
    expect(nullRows.map((r) => r.content)).toEqual(['no-actor']);

    // `actor = ?` with ? bound to NULL never matches (3-valued logic).
    const eqRows = await memory.sql<{ content: string }>`
      SELECT content FROM episodes WHERE actor = ${null}
    `;
    expect(eqRows.length).toBe(0);
  });
});

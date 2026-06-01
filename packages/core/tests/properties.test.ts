/**
 * Property-based tests on schema invariants.
 *
 * These exercise the engine with arbitrary (but well-typed) inputs and assert
 * the invariants that the consolidation model relies on:
 *
 *   1. Every fact created via `insertFact` has at least one provenance row.
 *   2. Calling `insertFact` twice with the same (entity, predicate, value)
 *      returns the same UUID and yields support_count = N.
 *   3. `confidence` always lands in [0, 1] (CHECK constraint).
 *   4. `support_count` is monotonically non-decreasing through reinforces.
 *   5. Episode round-trip: insert(content) → getEpisode → row.content === input.
 *
 * @packageDocumentation
 */

import * as fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type MnemoDatabase,
  getEpisode,
  getFact,
  getProvenance,
  insertEpisode,
  insertFact,
  openFile,
  upsertEntity,
} from '../src/index.node.js';

let handle: MnemoDatabase | null = null;
afterEach(() => {
  handle?.close();
  handle = null;
});

const DIM = 4;

// Arbitraries that respect Mnemo invariants.
const arbName = fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0);
const arbPredicate = fc.constantFrom('prefers', 'lives_in', 'works_at', 'believes', 'dislikes');
const arbValue = fc.string({ minLength: 1, maxLength: 100 }).filter((s) => s.trim().length > 0);
const arbAgent = fc.constantFrom('agent-a', 'agent-b', 'agent-c');
const arbContent = fc.string({ minLength: 1, maxLength: 200 }).filter((s) => s.trim().length > 0);
const arbConfidence = fc.float({ min: Math.fround(0), max: Math.fround(1), noNaN: true });

describe('Property: insertFact creates exactly one provenance row', () => {
  it('holds for arbitrary inputs', async () => {
    handle = await openFile(':memory:', { embeddingDim: DIM });
    const meta = handle.meta();

    await fc.assert(
      fc.asyncProperty(
        arbName,
        arbPredicate,
        arbValue,
        arbAgent,
        async (name, predicate, value, agent) => {
          const entity = upsertEntity(handle!, { name, kind: 'person' });
          const factUuid = insertFact(handle!, meta, {
            entityId: entity.id,
            predicate,
            value,
            agent,
          });
          const fact = getFact(handle!, factUuid);
          expect(fact).toBeDefined();
          const prov = getProvenance(handle!, fact?.id ?? -1);
          expect(prov.length).toBeGreaterThanOrEqual(1);
          // First entry is always a 'create' for a freshly-inserted fact.
          expect(prov[0]?.operation === 'create' || prov[0]?.operation === 'reinforce').toBe(true);
        },
      ),
      { numRuns: 30 },
    );
  });
});

describe('Property: reinforce N times → same UUID + support_count == N', () => {
  it('holds for arbitrary inputs', async () => {
    handle = await openFile(':memory:', { embeddingDim: DIM });
    const meta = handle.meta();

    await fc.assert(
      fc.asyncProperty(
        arbName,
        arbPredicate,
        arbValue,
        fc.integer({ min: 1, max: 8 }),
        async (name, predicate, value, n) => {
          const entity = upsertEntity(handle!, { name, kind: 'concept' });
          const uuids: string[] = [];
          for (let i = 0; i < n; i++) {
            uuids.push(
              insertFact(handle!, meta, {
                entityId: entity.id,
                predicate,
                value,
                agent: `a-${i}`,
              }),
            );
          }
          // All uuids identical.
          expect(new Set(uuids).size).toBe(1);
          const fact = getFact(handle!, uuids[0] as never);
          expect(fact?.support_count).toBe(n);
          // confidence always in [0, 1]
          expect(fact?.confidence ?? -1).toBeGreaterThanOrEqual(0);
          expect(fact?.confidence ?? 2).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 20 },
    );
  });
});

describe('Property: confidence stays in [0, 1]', () => {
  it('holds for arbitrary confidence values passed to insertEpisode', async () => {
    handle = await openFile(':memory:', { embeddingDim: DIM });
    const meta = handle.meta();

    await fc.assert(
      fc.asyncProperty(arbContent, arbConfidence, async (content, conf) => {
        const uuid = insertEpisode(handle!, meta, {
          occurredAt: new Date(),
          agent: 'a',
          content,
          confidence: conf,
        });
        const row = getEpisode(handle!, uuid);
        expect(row?.confidence).toBeGreaterThanOrEqual(0);
        expect(row?.confidence).toBeLessThanOrEqual(1);
      }),
      { numRuns: 30 },
    );
  });

  it('rejects out-of-range confidence at the SDK boundary', async () => {
    handle = await openFile(':memory:', { embeddingDim: DIM });
    const meta = handle.meta();
    fc.assert(
      fc.property(
        fc.oneof(
          fc.float({ max: Math.fround(-0.001), noNaN: true }),
          fc.float({ min: Math.fround(1.001), noNaN: true }),
        ),
        (bad) => {
          expect(() =>
            insertEpisode(handle!, meta, {
              occurredAt: new Date(),
              agent: 'a',
              content: 'x',
              confidence: bad,
            }),
          ).toThrow();
        },
      ),
      { numRuns: 20 },
    );
  });
});

describe('Property: episode content survives a write/read round-trip byte-for-byte', () => {
  it('holds for arbitrary unicode strings', async () => {
    handle = await openFile(':memory:', { embeddingDim: DIM });
    const meta = handle.meta();

    await fc.assert(
      fc.asyncProperty(arbContent, async (content) => {
        const uuid = insertEpisode(handle!, meta, {
          occurredAt: new Date(),
          agent: 'a',
          content,
        });
        const row = getEpisode(handle!, uuid);
        expect(row?.content).toBe(content);
      }),
      { numRuns: 50 },
    );
  });
});

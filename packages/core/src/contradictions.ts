/**
 * CRUD helpers for the `contradictions` table.
 *
 * A **contradiction** is an explicit record that two facts are
 * mutually-incompatible. The SDK does not auto-detect contradictions in
 * v0.x — it only records them when a caller asserts one. Detection is the
 * client's job (consolidation logic ships in v1.1).
 *
 * Resolution semantics (see ADR-0005):
 *   - `a_wins`     → fact B's status flips to `'contradicted'`.
 *   - `b_wins`     → fact A's status flips to `'contradicted'`.
 *   - `both_valid` → neither status changes (e.g. multi-modal facts).
 *   - `unresolved` → neither status changes; flagged for human review.
 *
 * Every status flip also writes a provenance row with operation `contradict`.
 *
 * @packageDocumentation
 */

import type { MnemoDatabase } from './db.js';
import { MnemoError } from './errors.js';
import { getFact } from './facts.js';
import { logProvenance } from './provenance.js';
import type { FactUuid } from './types.js';

/** Possible resolutions for a contradiction. */
export type ContradictionResolution = 'a_wins' | 'b_wins' | 'both_valid' | 'unresolved';

/** Input shape for {@link insertContradiction}. */
export interface InsertContradictionInput {
  /** UUID of the first fact. */
  factA: FactUuid;
  /** UUID of the second fact. */
  factB: FactUuid;
  /** Resolution strategy. */
  resolution: ContradictionResolution;
  /** Agent (or user identifier) that resolved it. */
  resolvedBy: string;
  /** Free-form notes attached to both provenance rows. */
  notes?: string;
}

/** Raw row shape returned by the engine. */
export interface ContradictionRow {
  id: number;
  fact_a_id: number;
  fact_b_id: number;
  detected_at: string;
  resolution: ContradictionResolution | null;
  resolved_by: string | null;
  resolved_at: string | null;
}

/**
 * Record a contradiction between two facts and apply its resolution.
 *
 * - Both facts must exist; otherwise throws `INVALID_ARGUMENT`.
 * - Facts cannot contradict themselves; throws `INVALID_ARGUMENT`.
 * - On `a_wins`/`b_wins`, the losing fact's `status` is set to
 *   `'contradicted'` and a `contradict` provenance row is logged.
 *
 * Returns the newly-inserted `contradictions.id`.
 */
export function insertContradiction(db: MnemoDatabase, input: InsertContradictionInput): number {
  if (input.factA === input.factB) {
    throw new MnemoError('INVALID_ARGUMENT', `a fact cannot contradict itself (${input.factA})`);
  }

  return db.transaction(() => {
    const a = getFact(db, input.factA);
    const b = getFact(db, input.factB);
    if (a === undefined) {
      throw new MnemoError('INVALID_ARGUMENT', `fact_a not found: ${input.factA}`);
    }
    if (b === undefined) {
      throw new MnemoError('INVALID_ARGUMENT', `fact_b not found: ${input.factB}`);
    }

    const info = db
      .prepare(
        `INSERT INTO contradictions
           (fact_a_id, fact_b_id, resolution, resolved_by, resolved_at)
         VALUES (?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))`,
      )
      .run(a.id, b.id, input.resolution, input.resolvedBy);

    // Apply resolution.
    if (input.resolution === 'a_wins') {
      db.prepare("UPDATE facts SET status = 'contradicted' WHERE id = ?").run(b.id);
      logProvenance(db, {
        factId: b.id,
        operation: 'contradict',
        agent: input.resolvedBy,
        notes: input.notes ?? `lost to fact ${a.uuid}`,
      });
    } else if (input.resolution === 'b_wins') {
      db.prepare("UPDATE facts SET status = 'contradicted' WHERE id = ?").run(a.id);
      logProvenance(db, {
        factId: a.id,
        operation: 'contradict',
        agent: input.resolvedBy,
        notes: input.notes ?? `lost to fact ${b.uuid}`,
      });
    }
    // 'both_valid' / 'unresolved' leave statuses untouched.

    return Number(info.lastInsertRowid);
  });
}

/** Return every contradiction involving a given fact. */
export function getContradictionsForFact(
  db: MnemoDatabase,
  factUuid: FactUuid,
): ContradictionRow[] {
  return db
    .prepare(
      `SELECT c.*
       FROM contradictions c
       JOIN facts f ON f.id = c.fact_a_id OR f.id = c.fact_b_id
       WHERE f.uuid = ?
       ORDER BY c.detected_at DESC`,
    )
    .all<ContradictionRow>(factUuid);
}

/** Filters for {@link listContradictions}. */
export interface ListContradictionsOptions {
  /** Only contradictions whose `resolution` is null/unresolved. */
  unresolvedOnly?: boolean;
  /** Maximum rows. Default: 100. */
  limit?: number;
}

/** Paginated list of contradictions, newest first. */
export function listContradictions(
  db: MnemoDatabase,
  opts: ListContradictionsOptions = {},
): ContradictionRow[] {
  const limit = opts.limit ?? 100;
  const sql =
    opts.unresolvedOnly === true
      ? `SELECT * FROM contradictions
       WHERE resolution IS NULL OR resolution = 'unresolved'
       ORDER BY detected_at DESC LIMIT ?`
      : 'SELECT * FROM contradictions ORDER BY detected_at DESC LIMIT ?';
  return db.prepare(sql).all<ContradictionRow>(limit);
}

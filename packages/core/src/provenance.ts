/**
 * CRUD helpers for the `provenance` table.
 *
 * Every mutation to a fact MUST be accompanied by a provenance row — that is
 * the contract that makes Mnemo auditable. The helpers below are the only
 * recommended way to write provenance.
 *
 * @packageDocumentation
 */

import type { MnemoDatabase } from './db.js';
import type { ProvenanceOperation } from './types.js';

/** Input shape for {@link logProvenance}. */
export interface LogProvenanceInput {
  /** Foreign key into `facts.id`. */
  factId: number;
  /** Foreign key into `episodes.id`, when an episode triggered the change. */
  episodeId?: number | null;
  /** What kind of operation took place. */
  operation: ProvenanceOperation;
  /** Identifier of the actor (agent or user). */
  agent: string;
  /** Free-form notes. */
  notes?: string | null;
}

/** Raw row shape returned by the engine. */
export interface ProvenanceRow {
  id: number;
  fact_id: number;
  episode_id: number | null;
  operation: ProvenanceOperation;
  agent: string;
  created_at: string;
  notes: string | null;
}

/**
 * Append a provenance entry. Returns the inserted row id.
 *
 * Intended to be called from inside a transaction whose primary write is the
 * actual fact mutation, so a row never lands in `facts` without a matching
 * `provenance` row.
 */
export function logProvenance(db: MnemoDatabase, input: LogProvenanceInput): number {
  const info = db
    .prepare(
      `INSERT INTO provenance (fact_id, episode_id, operation, agent, notes)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(input.factId, input.episodeId ?? null, input.operation, input.agent, input.notes ?? null);
  return Number(info.lastInsertRowid);
}

/**
 * Return the full provenance chain for a fact, oldest first.
 */
export function getProvenance(db: MnemoDatabase, factId: number): ProvenanceRow[] {
  return db
    .prepare('SELECT * FROM provenance WHERE fact_id = ? ORDER BY created_at ASC, id ASC')
    .all<ProvenanceRow>(factId);
}

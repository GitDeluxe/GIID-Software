/**
 * CRUD helpers for the `facts` table.
 *
 * A **fact** is a consolidated semantic claim about an entity, of the form
 * `(entity, predicate, value)`. Facts are mutable, versioned and carry a
 * `support_count` reflecting how many episodes back them up.
 *
 * The engine layer keeps the API deliberately small — consolidation (merging
 * episodes into facts, decaying old ones, scheduling reinforcement) lives in
 * the client. See CDC §3 layer 3.
 *
 * @packageDocumentation
 */

import type { MnemoDatabase } from './db.js';
import { packEmbedding } from './embeddings.js';
import { MnemoError } from './errors.js';
import { newFactUuid } from './ids.js';
import { logProvenance } from './provenance.js';
import type { FactStatus, FactUuid, MnemoMeta } from './types.js';

/** Input accepted by {@link insertFact}. */
export interface InsertFactInput {
  /** Foreign key into `entities.id`. Required. */
  entityId: number;
  /** Predicate name (`prefers`, `lives_in`, `works_at`, …). Required. */
  predicate: string;
  /** Free-form value. Required. */
  value: string;
  /** Optional pre-computed embedding for the value (used by recall-on-facts). */
  valueEmbedding?: Float32Array | null;
  /** Confidence in `[0, 1]`. Default: `1.0`. */
  confidence?: number;
  /** Agent that owns the write. Required for provenance. */
  agent: string;
  /** Optional episode that triggered the creation — links provenance. */
  episodeId?: number | null;
  /** Operation label for the provenance entry. Default: `'create'`. */
  operation?: 'create' | 'reinforce';
  /** Notes for the provenance entry. */
  notes?: string | null;
}

/** Raw row shape returned by the engine. Mirrors SQL columns. */
export interface FactRow {
  id: number;
  uuid: FactUuid;
  entity_id: number;
  predicate: string;
  value: string;
  value_embedding: Uint8Array | null;
  support_count: number;
  confidence: number;
  first_seen: string;
  last_seen: string;
  decay_score: number;
  status: FactStatus;
  revision: number;
  parent_id: number | null;
}

/**
 * Insert a new fact OR reinforce an existing one with the same
 * `(entity_id, predicate, value, revision=1)`.
 *
 * Reinforcement behaviour: if a fact already exists with the same natural key
 * and `status = 'active'`, its `support_count` and `last_seen` are bumped,
 * and a `reinforce` provenance row is logged. Otherwise a new row is created
 * and a `create` provenance row is logged.
 *
 * Returns the resulting fact's UUID (existing or freshly minted).
 */
export function insertFact(
  db: MnemoDatabase,
  meta: Pick<MnemoMeta, 'embeddingDim'>,
  input: InsertFactInput,
): FactUuid {
  if (input.predicate.length === 0 || input.value.length === 0) {
    throw new MnemoError('INVALID_ARGUMENT', 'fact predicate and value must be non-empty');
  }

  const confidence = input.confidence ?? 1.0;
  if (confidence < 0 || confidence > 1) {
    throw new MnemoError(
      'INVALID_ARGUMENT',
      `fact.confidence must be in [0, 1] (got ${confidence})`,
    );
  }

  let embeddingBlob: Uint8Array | null = null;
  if (input.valueEmbedding !== undefined && input.valueEmbedding !== null) {
    if (input.valueEmbedding.length !== meta.embeddingDim) {
      throw new MnemoError(
        'EMBEDDING_DIM_MISMATCH',
        `fact.valueEmbedding has dim ${input.valueEmbedding.length}, expected ${meta.embeddingDim}`,
      );
    }
    embeddingBlob = packEmbedding(input.valueEmbedding);
  }

  return db.transaction(() => {
    const existing = db
      .prepare(
        `SELECT * FROM facts
         WHERE entity_id = ? AND predicate = ? AND value = ? AND revision = 1
         LIMIT 1`,
      )
      .get<FactRow>(input.entityId, input.predicate, input.value);

    if (existing !== undefined && existing.status === 'active') {
      // Reinforce.
      db.prepare(
        `UPDATE facts
         SET support_count = support_count + 1,
             last_seen = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
             confidence = MIN(1.0, confidence + 0.05),
             decay_score = 1.0
         WHERE id = ?`,
      ).run(existing.id);

      logProvenance(db, {
        factId: existing.id,
        episodeId: input.episodeId ?? null,
        operation: input.operation ?? 'reinforce',
        agent: input.agent,
        notes: input.notes ?? null,
      });

      return existing.uuid;
    }

    // Create.
    const uuid = newFactUuid();
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO facts
           (uuid, entity_id, predicate, value, value_embedding,
            support_count, confidence, first_seen, last_seen, decay_score,
            status, revision, parent_id)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, 1.0, 'active', 1, NULL)`,
      )
      .run(uuid, input.entityId, input.predicate, input.value, embeddingBlob, confidence, now, now);

    logProvenance(db, {
      factId: Number(info.lastInsertRowid),
      episodeId: input.episodeId ?? null,
      operation: 'create',
      agent: input.agent,
      notes: input.notes ?? null,
    });

    return uuid;
  });
}

/** Look up a fact by UUID. */
export function getFact(db: MnemoDatabase, uuid: FactUuid): FactRow | undefined {
  return db.prepare('SELECT * FROM facts WHERE uuid = ?').get<FactRow>(uuid);
}

/** Filters for {@link listFactsByEntity}. */
export interface ListFactsOptions {
  /** Filter on a specific predicate. */
  predicate?: string;
  /** Filter on a status. Default: `'active'`. Pass `'*'` for all statuses. */
  status?: FactStatus | '*';
  /** Maximum rows. Default: 100. */
  limit?: number;
  /** Offset for pagination. */
  offset?: number;
}

/** List facts attached to a given entity. */
export function listFactsByEntity(
  db: MnemoDatabase,
  entityId: number,
  opts: ListFactsOptions = {},
): FactRow[] {
  const where: string[] = ['entity_id = ?'];
  const params: unknown[] = [entityId];

  const status = opts.status ?? 'active';
  if (status !== '*') {
    where.push('status = ?');
    params.push(status);
  }
  if (opts.predicate !== undefined) {
    where.push('predicate = ?');
    params.push(opts.predicate);
  }

  const sql = `SELECT * FROM facts WHERE ${where.join(' AND ')}
               ORDER BY confidence DESC, decay_score DESC, last_seen DESC
               LIMIT ? OFFSET ?`;
  return db.prepare(sql).all<FactRow>(...params, opts.limit ?? 100, opts.offset ?? 0);
}

/**
 * Mark a fact as retired (soft-delete without contradiction). A `retire`
 * provenance row is logged.
 */
export function retireFact(db: MnemoDatabase, uuid: FactUuid, agent: string, notes?: string): void {
  db.transaction(() => {
    const fact = getFact(db, uuid);
    if (fact === undefined) {
      throw new MnemoError('INVALID_ARGUMENT', `fact ${uuid} does not exist`);
    }
    if (fact.status !== 'active') return; // idempotent

    db.prepare("UPDATE facts SET status = 'retired' WHERE id = ?").run(fact.id);
    logProvenance(db, {
      factId: fact.id,
      operation: 'retire',
      agent,
      notes: notes ?? null,
    });
  });
}

/**
 * Mark a fact as forgotten (soft-delete at user request). A `forget`
 * provenance row is logged but the fact row itself stays for audit.
 */
export function forgetFact(db: MnemoDatabase, uuid: FactUuid, agent: string, notes?: string): void {
  db.transaction(() => {
    const fact = getFact(db, uuid);
    if (fact === undefined) {
      throw new MnemoError('INVALID_ARGUMENT', `fact ${uuid} does not exist`);
    }
    db.prepare("UPDATE facts SET status = 'forgotten' WHERE id = ?").run(fact.id);
    logProvenance(db, {
      factId: fact.id,
      operation: 'forget',
      agent,
      notes: notes ?? null,
    });
  });
}

/**
 * Permanently delete a fact and its directly-attached provenance rows.
 *
 * **Irreversible.** Unlike {@link forgetFact} (which is a soft-delete that
 * preserves provenance), this removes the row entirely. Use cases: GDPR
 * erasure requests, accidental writes of sensitive data, test cleanup.
 *
 * The CDC §4 promises "hard delete + provenance trail conservée". In v1.0.x
 * we hard-delete the cascade — preserving orphaned provenance requires a
 * schema change (drop NOT NULL on `provenance.fact_id`) and is scheduled for
 * the next MINOR bump (see ADR-0006).
 */
export function purgeFact(db: MnemoDatabase, uuid: FactUuid): void {
  db.transaction(() => {
    const fact = getFact(db, uuid);
    if (fact === undefined) {
      throw new MnemoError('INVALID_ARGUMENT', `fact ${uuid} does not exist`);
    }
    // FK CASCADE on provenance.fact_id removes the rows for us.
    db.prepare('DELETE FROM facts WHERE id = ?').run(fact.id);
  });
}

/**
 * Walk the `parent_id` chain backwards to root, returning every revision of a
 * fact, oldest first.
 *
 * In v0.x facts are not yet auto-versioned on mutation — calls returning a
 * single-element array (`[self]`) are expected. The API contract is in place
 * so callers (Inspector audit timeline, future CLI `mnemo history`) can be
 * built today without changing later.
 */
export function getFactHistory(db: MnemoDatabase, uuid: FactUuid): FactRow[] {
  const chain: FactRow[] = [];
  let cursor: FactRow | undefined = getFact(db, uuid);
  const seen = new Set<number>(); // guard against accidental cycles
  while (cursor !== undefined && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor); // oldest first
    if (cursor.parent_id === null) break;
    cursor = db.prepare('SELECT * FROM facts WHERE id = ?').get<FactRow>(cursor.parent_id);
  }
  return chain;
}

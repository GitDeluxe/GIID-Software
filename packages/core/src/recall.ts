/**
 * Hybrid semantic + SQL search over episodes and facts.
 *
 * The query embedding is computed by the **client** (`@giid/lain-mnemo-client`)
 * — this layer only does the SQL work. Splitting it this way means the engine
 * can run in a tight loop (e.g. tests, benchmarks) without booting an
 * embeddings backend.
 *
 * The query strategy is a single SQL pass that:
 *
 *  1. computes `cosine_sim(embedding, ?)` for every candidate row;
 *  2. applies filters (entity, agent, actor, status, time window);
 *  3. keeps only rows with similarity ≥ `threshold`;
 *  4. orders by similarity descending and limits.
 *
 * @packageDocumentation
 */

import type { MnemoDatabase } from './db.js';
import { packEmbedding } from './embeddings.js';
import type { EpisodeRow } from './episodes.js';
import { MnemoError } from './errors.js';
import type { FactRow } from './facts.js';
import type { FactStatus, MnemoMeta } from './types.js';

/** Filter knobs for {@link recallEpisodes} and {@link recallFacts}. */
export interface RecallFilter {
  /** Restrict to episodes about / facts attached to this entity name. */
  entity?: string;
  /** Restrict to entities of this kind. Requires `entity` to be set. */
  entityKind?: string;
  /** Restrict to episodes written by this agent. */
  agent?: string;
  /** Restrict to episodes whose `actor` matches. */
  actor?: string;
  /** Restrict to facts with this status. Default for facts: `'active'`. */
  status?: FactStatus;
  /** ISO timestamp lower bound (inclusive) on `occurred_at`. */
  since?: Date | string;
  /** ISO timestamp upper bound (exclusive) on `occurred_at`. */
  until?: Date | string;
}

/** Options accepted by {@link recallEpisodes} / {@link recallFacts}. */
export interface RecallOptions {
  /** Maximum results. Default: `10`. */
  limit?: number;
  /** Minimum cosine similarity. Default: `0.0` (no threshold). */
  threshold?: number;
  /** Structured filters. */
  filter?: RecallFilter;
}

/** Episode + similarity score returned by {@link recallEpisodes}. */
export interface EpisodeRecallResult {
  episode: EpisodeRow;
  similarity: number;
}

/** Fact + similarity score returned by {@link recallFacts}. */
export interface FactRecallResult {
  fact: FactRow;
  similarity: number;
}

/**
 * Semantic search over `episodes.embedding`, returning episodes ranked by
 * cosine similarity to the supplied query embedding.
 *
 * @param queryEmbedding  Embedding of the query string, dim must match
 *                        `mnemo_meta.embedding_dim`.
 */
export function recallEpisodes(
  db: MnemoDatabase,
  meta: Pick<MnemoMeta, 'embeddingDim'>,
  queryEmbedding: Float32Array,
  opts: RecallOptions = {},
): EpisodeRecallResult[] {
  if (queryEmbedding.length !== meta.embeddingDim) {
    throw new MnemoError(
      'EMBEDDING_DIM_MISMATCH',
      `recall query embedding has dim ${queryEmbedding.length}, expected ${meta.embeddingDim}`,
    );
  }

  const queryBlob = packEmbedding(queryEmbedding);
  const limit = opts.limit ?? 10;
  const threshold = opts.threshold ?? 0;
  const filter = opts.filter ?? {};

  const where: string[] = ['e.embedding IS NOT NULL'];
  const params: unknown[] = [];

  if (filter.actor !== undefined) {
    where.push('e.actor = ?');
    params.push(filter.actor);
  }
  if (filter.agent !== undefined) {
    where.push('e.agent = ?');
    params.push(filter.agent);
  }
  if (filter.since !== undefined) {
    where.push('e.occurred_at >= ?');
    params.push(toIso(filter.since));
  }
  if (filter.until !== undefined) {
    where.push('e.occurred_at < ?');
    params.push(toIso(filter.until));
  }
  // `filter.entity` translates to a join on entities via `actor = entity.name`.
  // This is a deliberate simplification for v0.2: episodes don't have an
  // entity_id column yet; we use `actor` as a proxy. Wider entity-linked
  // search lands when the consolidation layer (Week 5+) populates facts.
  if (filter.entity !== undefined) {
    where.push('e.actor = ?');
    params.push(filter.entity);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  const sql = `
    WITH scored AS (
      SELECT e.*, cosine_sim(e.embedding, ?) AS similarity
      FROM episodes e
      ${whereSql}
    )
    SELECT * FROM scored
    WHERE similarity >= ?
    ORDER BY similarity DESC, occurred_at DESC
    LIMIT ?`;

  const rows = db
    .prepare(sql)
    .all<EpisodeRow & { similarity: number }>(queryBlob, ...params, threshold, limit);

  return rows.map((row) => {
    const { similarity, ...episode } = row;
    return { episode: episode as EpisodeRow, similarity };
  });
}

/**
 * Semantic search over `facts.value_embedding`, returning facts ranked by
 * cosine similarity to the supplied query embedding.
 */
export function recallFacts(
  db: MnemoDatabase,
  meta: Pick<MnemoMeta, 'embeddingDim'>,
  queryEmbedding: Float32Array,
  opts: RecallOptions = {},
): FactRecallResult[] {
  if (queryEmbedding.length !== meta.embeddingDim) {
    throw new MnemoError(
      'EMBEDDING_DIM_MISMATCH',
      `recall query embedding has dim ${queryEmbedding.length}, expected ${meta.embeddingDim}`,
    );
  }

  const queryBlob = packEmbedding(queryEmbedding);
  const limit = opts.limit ?? 10;
  const threshold = opts.threshold ?? 0;
  const filter = opts.filter ?? {};

  const where: string[] = ['f.value_embedding IS NOT NULL'];
  const params: unknown[] = [];

  const status = filter.status ?? 'active';
  where.push('f.status = ?');
  params.push(status);

  if (filter.entity !== undefined) {
    where.push('en.name = ?');
    params.push(filter.entity);
    if (filter.entityKind !== undefined) {
      where.push('en.kind = ?');
      params.push(filter.entityKind);
    }
  }

  const joinSql = filter.entity !== undefined ? 'JOIN entities en ON en.id = f.entity_id' : '';
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const sql = `
    WITH scored AS (
      SELECT f.*, cosine_sim(f.value_embedding, ?) AS similarity
      FROM facts f
      ${joinSql}
      ${whereSql}
    )
    SELECT * FROM scored
    WHERE similarity >= ?
    ORDER BY similarity DESC, confidence DESC
    LIMIT ?`;

  const rows = db
    .prepare(sql)
    .all<FactRow & { similarity: number }>(queryBlob, ...params, threshold, limit);

  return rows.map((row) => {
    const { similarity, ...fact } = row;
    return { fact: fact as FactRow, similarity };
  });
}

// ─── helpers ──────────────────────────────────────────────────────────────

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

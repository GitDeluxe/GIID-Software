/**
 * CRUD helpers for the `episodes` table.
 *
 * An **episode** is a dated, immutable observation written by an agent. It is
 * the rawest layer of Mnemo's memory model: everything else (facts,
 * contradictions, decay) is derived from episodes by consolidation.
 *
 * @packageDocumentation
 */

import type { MnemoDatabase } from './db.js';
import { packEmbedding } from './embeddings.js';
import { MnemoError } from './errors.js';
import { newEpisodeUuid } from './ids.js';
import type { EpisodeUuid, MnemoMeta } from './types.js';

/** Input shape accepted by {@link insertEpisode}. */
export interface InsertEpisodeInput {
  /** Pre-generated UUID. Default: a fresh `newEpisodeUuid()`. */
  uuid?: EpisodeUuid;
  /** When did the observed thing happen. Required. */
  occurredAt: Date | string;
  /** Who recorded it (an agent identifier). Required. */
  agent: string;
  /** Who/what it is about. May be `null` for environmental observations. */
  actor?: string | null;
  /** Textual content. Required, must be non-empty. */
  content: string;
  /**
   * Optional pre-computed embedding. The SDK does NOT auto-embed at the engine
   * layer — the client (`@giid/lain-mnemo-client`) is responsible for that.
   * If supplied, its dimension MUST match `mnemo_meta.embedding_dim`.
   */
  embedding?: Float32Array | null;
  /** Confidence in `[0, 1]`. Default: `1.0`. */
  confidence?: number;
  /** Free-form pointer to the source (chat id, URL, document id, …). */
  sourceRef?: string | null;
  /** Arbitrary JSON-serialisable metadata. */
  metadata?: Record<string, unknown> | null;
}

/** Raw row shape returned by the engine. Field names mirror the SQL columns. */
export interface EpisodeRow {
  id: number;
  uuid: EpisodeUuid;
  occurred_at: string;
  recorded_at: string;
  agent: string;
  actor: string | null;
  content: string;
  embedding: Uint8Array | null;
  confidence: number;
  source_ref: string | null;
  metadata: string | null;
}

/** Insert a single episode and return its UUID. */
export function insertEpisode(
  db: MnemoDatabase,
  meta: Pick<MnemoMeta, 'embeddingDim'>,
  input: InsertEpisodeInput,
): EpisodeUuid {
  if (input.content.length === 0) {
    throw new MnemoError('INVALID_ARGUMENT', 'episode.content must be non-empty');
  }
  if (input.agent.length === 0) {
    throw new MnemoError('INVALID_ARGUMENT', 'episode.agent must be non-empty');
  }

  const confidence = input.confidence ?? 1.0;
  if (confidence < 0 || confidence > 1) {
    throw new MnemoError(
      'INVALID_ARGUMENT',
      `episode.confidence must be in [0, 1] (got ${confidence})`,
    );
  }

  let embeddingBlob: Uint8Array | null = null;
  if (input.embedding !== undefined && input.embedding !== null) {
    if (input.embedding.length !== meta.embeddingDim) {
      throw new MnemoError(
        'EMBEDDING_DIM_MISMATCH',
        `episode.embedding has dim ${input.embedding.length}, expected ${meta.embeddingDim}`,
      );
    }
    embeddingBlob = packEmbedding(input.embedding);
  }

  const uuid = input.uuid ?? newEpisodeUuid();
  const occurredAt = toIso(input.occurredAt);
  const metadataJson =
    input.metadata !== undefined && input.metadata !== null ? JSON.stringify(input.metadata) : null;

  db.prepare(
    `INSERT INTO episodes
       (uuid, occurred_at, agent, actor, content, embedding, confidence, source_ref, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    uuid,
    occurredAt,
    input.agent,
    input.actor ?? null,
    input.content,
    embeddingBlob,
    confidence,
    input.sourceRef ?? null,
    metadataJson,
  );

  return uuid;
}

/** Look up a single episode by UUID. */
export function getEpisode(db: MnemoDatabase, uuid: EpisodeUuid): EpisodeRow | undefined {
  return db.prepare('SELECT * FROM episodes WHERE uuid = ?').get<EpisodeRow>(uuid);
}

/** Filters for {@link listEpisodes}. */
export interface ListEpisodesOptions {
  /** Restrict to episodes about this actor. */
  actor?: string;
  /** Restrict to episodes written by this agent. */
  agent?: string;
  /** ISO timestamp lower bound (inclusive). */
  since?: Date | string;
  /** ISO timestamp upper bound (exclusive). */
  until?: Date | string;
  /** Maximum number of rows. Default: 100. */
  limit?: number;
  /** Offset for pagination. */
  offset?: number;
  /** Sort direction on `occurred_at`. Default: `'desc'`. */
  order?: 'asc' | 'desc';
}

/** Paginated list of episodes, optionally filtered. */
export function listEpisodes(db: MnemoDatabase, opts: ListEpisodesOptions = {}): EpisodeRow[] {
  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.actor !== undefined) {
    where.push('actor = ?');
    params.push(opts.actor);
  }
  if (opts.agent !== undefined) {
    where.push('agent = ?');
    params.push(opts.agent);
  }
  if (opts.since !== undefined) {
    where.push('occurred_at >= ?');
    params.push(toIso(opts.since));
  }
  if (opts.until !== undefined) {
    where.push('occurred_at < ?');
    params.push(toIso(opts.until));
  }

  const whereSql = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`;
  const order = (opts.order ?? 'desc').toUpperCase();
  const limit = opts.limit ?? 100;
  const offset = opts.offset ?? 0;

  const sql = `SELECT * FROM episodes ${whereSql} ORDER BY occurred_at ${order} LIMIT ? OFFSET ?`;
  return db.prepare(sql).all<EpisodeRow>(...params, limit, offset);
}

/** Total number of episodes matching the same filters as {@link listEpisodes}. */
export function countEpisodes(db: MnemoDatabase, opts: ListEpisodesOptions = {}): number {
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.actor !== undefined) {
    where.push('actor = ?');
    params.push(opts.actor);
  }
  if (opts.agent !== undefined) {
    where.push('agent = ?');
    params.push(opts.agent);
  }
  if (opts.since !== undefined) {
    where.push('occurred_at >= ?');
    params.push(toIso(opts.since));
  }
  if (opts.until !== undefined) {
    where.push('occurred_at < ?');
    params.push(toIso(opts.until));
  }
  const whereSql = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`;
  const row = db
    .prepare(`SELECT COUNT(*) AS n FROM episodes ${whereSql}`)
    .get<{ n: number }>(...params);
  return row?.n ?? 0;
}

// ─── helpers ──────────────────────────────────────────────────────────────

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

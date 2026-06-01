/**
 * `@giid/lain-mnemo-client` — fluent SDK on top of `@giid/lain-mnemo`.
 *
 * Wraps the engine and an `EmbeddingAdapter` behind a single ergonomic class:
 * `Mnemo`. Most consumers should reach for this package; the engine alone is
 * intended for tooling, migrations and tests.
 *
 * @example
 * ```ts
 * import { Mnemo } from '@giid/lain-mnemo-client';
 * import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';
 *
 * const memory = await Mnemo.open('./greg.mnemo', {
 *   agent: 'claude-code',
 *   embeddings: new OllamaAdapter(),
 * });
 *
 * await memory.remember({
 *   content: 'Geny mentioned Vietnamese cuisine',
 *   actor: 'Geny',
 * });
 *
 * const results = await memory.recall("Geny's food preferences", { limit: 5 });
 * for (const r of results) {
 *   console.log(r.similarity.toFixed(3), r.episode.content);
 * }
 *
 * await memory.close();
 * ```
 *
 * @packageDocumentation
 */

import {
  type ContradictionResolution,
  type ContradictionRow,
  type EntityRow,
  type EntityUuid,
  type EpisodeRecallResult,
  type EpisodeRow,
  type EpisodeUuid,
  type FactRecallResult,
  type FactRow,
  type FactStatus,
  type FactUuid,
  type ListEpisodesOptions,
  type ListFactsOptions,
  type MnemoDatabase,
  MnemoError,
  type MnemoInitOptions,
  type MnemoMeta,
  type ProvenanceRow,
  type RecallFilter,
  forgetFact,
  getContradictionsForFact,
  getFact,
  getFactHistory,
  getProvenance,
  insertContradiction,
  insertEpisode,
  insertFact,
  listContradictions,
  listEntities,
  listEpisodes,
  listFactsByEntity,
  openBytes,
  openFile,
  purgeFact,
  recallEpisodes,
  recallFacts,
  retireFact,
  upsertEntity,
} from '@giid/lain-mnemo';
import { MockAdapter } from '@giid/lain-mnemo-embeddings/mock';

/** Embedding adapter contract — copy of the one in `@giid/lain-mnemo-embeddings`. */
export interface EmbeddingAdapter {
  readonly model: string;
  readonly dim: number;
  embed(text: string): Promise<Float32Array>;
  embedMany(texts: readonly string[]): Promise<Float32Array[]>;
}

/** Options accepted by `Mnemo.open()`. */
export interface MnemoOpenOptions extends MnemoInitOptions {
  /**
   * Identifier of the agent writing to this memory. Recorded in
   * `episodes.agent` and `provenance.agent`.
   */
  agent: string;

  /**
   * Embeddings adapter. If omitted, a `MockAdapter` is used — useful for tests
   * but unsuitable for production semantic search.
   */
  embeddings?: EmbeddingAdapter;
}

/** Input accepted by `memory.remember()`. */
export interface RememberInput {
  /** Free-form textual content. Required, must be non-empty. */
  content: string;
  /** Who/what the episode is about. */
  actor?: string;
  /** When did the thing happen. Default: `new Date()`. */
  occurredAt?: Date | string;
  /** Free-form pointer to the source. */
  source?: string;
  /** Override the agent that opened the database. */
  agent?: string;
  /** Confidence in `[0, 1]`. Default: `1.0`. */
  confidence?: number;
  /** Arbitrary metadata, JSON-serialised. */
  metadata?: Record<string, unknown>;
  /**
   * Optional structured extraction. When provided, the SDK also upserts the
   * entity and inserts/reinforces the corresponding fact, with provenance
   * linked to the episode.
   */
  extract?: {
    entity: string;
    entityKind?: string;
    predicate: string;
    value: string;
  };
  /**
   * Skip embedding computation. Useful for bulk-import flows that compute
   * embeddings separately, or for testing without an embeddings backend.
   */
  skipEmbedding?: boolean;
}

/** Return shape of `memory.remember()`. */
export interface RememberResult {
  episodeUuid: EpisodeUuid;
  factUuid?: FactUuid;
  entityUuid?: EntityUuid;
}

/** Options accepted by `memory.recall()`. */
export interface RecallOptions {
  /** Maximum results. Default: `10`. */
  limit?: number;
  /** Minimum cosine similarity. Default: `0` (no threshold). */
  threshold?: number;
  /** Structured filters (entity, agent, actor, time window, …). */
  filter?: RecallFilter;
  /**
   * Search target. Default: `'episodes'` — the most general signal.
   * `'facts'` searches consolidated facts by their `value_embedding`.
   */
  target?: 'episodes' | 'facts';
}

/** Discriminated result type for `memory.recall()`. */
export type RecallResult =
  | ({ kind: 'episode' } & EpisodeRecallResult)
  | ({ kind: 'fact' } & FactRecallResult);

// ──────────────────────────────────────────────────────────────────────────

/**
 * The user-facing memory handle. The public surface is documented in
 * [CDC §4](../../docs/CDC.md#4-api-publique-du-sdk).
 */
export class Mnemo {
  private constructor(
    private readonly db: MnemoDatabase,
    private readonly meta: MnemoMeta,
    private readonly adapter: EmbeddingAdapter,
    /** Default agent used when `remember()` doesn't override. */
    public readonly agent: string,
  ) {}

  /** Open or create a Mnemo file. */
  public static async open(path: string, opts: MnemoOpenOptions): Promise<Mnemo> {
    if (opts.agent.length === 0) {
      throw new MnemoError('INVALID_ARGUMENT', 'Mnemo.open requires a non-empty `agent`');
    }

    const adapter = opts.embeddings ?? new MockAdapter({ dim: opts.embeddingDim ?? 768 });

    // If the caller specified an embedding model/dim, they must match the
    // adapter, otherwise the file would become unreadable by the adapter
    // later. Apply adapter's settings as defaults when the user did not.
    const init: MnemoInitOptions = {
      embeddingModel: opts.embeddingModel ?? adapter.model,
      embeddingDim: opts.embeddingDim ?? adapter.dim,
      mnemoVersion: opts.mnemoVersion,
    };

    const db = await openFile(path, init);
    const meta = db.meta();

    if (meta.embeddingDim !== adapter.dim) {
      db.close();
      throw new MnemoError(
        'EMBEDDING_DIM_MISMATCH',
        `file embedding_dim is ${meta.embeddingDim} but adapter '${adapter.model}' produces dim ${adapter.dim}`,
      );
    }

    return new Mnemo(db, meta, adapter, opts.agent);
  }

  /** Read the file's metadata block. */
  public describe(): MnemoMeta {
    return this.meta;
  }

  /**
   * Record an episode. Computes the embedding (unless `skipEmbedding`) and
   * optionally upserts the corresponding entity + fact.
   */
  public async remember(input: RememberInput): Promise<RememberResult> {
    if (input.content.length === 0) {
      throw new MnemoError('INVALID_ARGUMENT', 'remember(): content must be non-empty');
    }

    const embedding = input.skipEmbedding ? null : await this.adapter.embed(input.content);
    const occurredAt = input.occurredAt ?? new Date();
    const agent = input.agent ?? this.agent;

    const episodeUuid = insertEpisode(this.db, this.meta, {
      occurredAt,
      agent,
      actor: input.actor ?? null,
      content: input.content,
      embedding,
      confidence: input.confidence,
      sourceRef: input.source ?? null,
      metadata: input.metadata ?? null,
    });

    const result: RememberResult = { episodeUuid };

    if (input.extract !== undefined) {
      const entity = upsertEntity(this.db, {
        name: input.extract.entity,
        kind: input.extract.entityKind,
      });
      const valueEmbedding = input.skipEmbedding
        ? null
        : await this.adapter.embed(input.extract.value);

      // Look up episode.id so we can link provenance.
      const episodeIdRow = this.db
        .prepare('SELECT id FROM episodes WHERE uuid = ?')
        .get<{ id: number }>(episodeUuid);

      const factUuid = insertFact(this.db, this.meta, {
        entityId: entity.id,
        predicate: input.extract.predicate,
        value: input.extract.value,
        valueEmbedding,
        confidence: input.confidence,
        agent,
        episodeId: episodeIdRow?.id ?? null,
      });

      result.entityUuid = entity.uuid;
      result.factUuid = factUuid;
    }

    return result;
  }

  /**
   * Semantic search. Embeds `query` via the adapter and runs `cosine_sim`
   * inside SQLite, returning ranked results.
   */
  public async recall(query: string, opts: RecallOptions = {}): Promise<RecallResult[]> {
    if (query.length === 0) {
      throw new MnemoError('INVALID_ARGUMENT', 'recall(): query must be non-empty');
    }

    const queryEmbedding = await this.adapter.embed(query);
    const target = opts.target ?? 'episodes';

    if (target === 'episodes') {
      const rows = recallEpisodes(this.db, this.meta, queryEmbedding, {
        limit: opts.limit,
        threshold: opts.threshold,
        filter: opts.filter,
      });
      return rows.map((r) => ({ kind: 'episode', ...r }));
    }

    const rows = recallFacts(this.db, this.meta, queryEmbedding, {
      limit: opts.limit,
      threshold: opts.threshold,
      filter: opts.filter,
    });
    return rows.map((r) => ({ kind: 'fact', ...r }));
  }

  /**
   * Power-user SQL escape hatch — a tagged template that turns every `${value}`
   * into a `?` placeholder, so values are **always** prepared, never
   * concatenated. Returns the rows from a `SELECT` (or `[]` for a write).
   *
   * @example
   * ```ts
   * const entityName = "Geny";
   * const rows = await memory.sql<{ value: string }>`
   *   SELECT value FROM v_active_facts
   *   WHERE entity_name = ${entityName}
   *   ORDER BY support_count DESC
   *   LIMIT ${10}
   * `;
   * ```
   *
   * Security note: the only way to embed a dynamic value is `${...}`. String
   * concatenation inside the template is interpreted as literal SQL by SQLite
   * — that's how SQL injection is structurally impossible with this API.
   * See [CDC §9](../../docs/CDC.md#9-sécurité).
   */
  public async sql<T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: readonly unknown[]
  ): Promise<T[]> {
    // Reject use as a plain function (e.g. `memory.sql('SELECT 1')`).
    if (!Array.isArray(strings) || typeof (strings as unknown[]).join !== 'function') {
      throw new MnemoError(
        'INVALID_ARGUMENT',
        "memory.sql is a tagged template — use it as memory.sql`SELECT ...` not memory.sql('SELECT ...')",
      );
    }

    // Build: strings[0] + '?' + strings[1] + '?' + … + strings[n]
    let sql = strings[0] ?? '';
    for (let i = 0; i < values.length; i++) {
      sql += `?${strings[i + 1] ?? ''}`;
    }

    const trimmed = sql.trimStart().toUpperCase();
    const stmt = this.db.prepare(sql);

    // `SELECT` and the CTE form `WITH … SELECT` return rows; anything else
    // (INSERT/UPDATE/DELETE/PRAGMA/CREATE…) returns nothing — run it and
    // surface a zero-length result for type uniformity.
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH ')) {
      return stmt.all<T>(...values);
    }
    stmt.run(...values);
    return [];
  }

  /**
   * Return a handle on an entity. Creates it if it doesn't exist.
   */
  public entity(name: string, kind?: string): EntityHandle {
    const row = upsertEntity(this.db, { name, kind });
    return new EntityHandle(this.db, this.meta, row, this.adapter, this.agent);
  }

  /** Return a handle on a fact, or `undefined` if the UUID is unknown. */
  public fact(uuid: FactUuid): FactHandle | undefined {
    const row = getFact(this.db, uuid);
    return row === undefined ? undefined : new FactHandle(this.db, row);
  }

  /** Paginated list of entities. */
  public entities(opts: { limit?: number; kind?: string } = {}): EntityRow[] {
    return listEntities(this.db, opts);
  }

  /** Paginated list of episodes (without semantic ordering). */
  public episodes(opts: ListEpisodesOptions = {}): EpisodeRow[] {
    return listEpisodes(this.db, opts);
  }

  /** Soft-delete a fact at the user's request. */
  public forget(uuid: FactUuid, opts: { reason?: string } = {}): void {
    forgetFact(this.db, uuid, this.agent, opts.reason);
  }

  /** Mark a fact as retired (no contradiction, just no longer relevant). */
  public retire(uuid: FactUuid, opts: { reason?: string } = {}): void {
    retireFact(this.db, uuid, this.agent, opts.reason);
  }

  /**
   * Record a contradiction between two facts.
   *
   * Depending on `resolution`, the losing fact's `status` is flipped to
   * `'contradicted'` and a `contradict` provenance row is logged on it.
   * See ADR-0005 for the model.
   */
  public contradict(
    factA: FactUuid,
    factB: FactUuid,
    opts: { resolution: ContradictionResolution; notes?: string },
  ): number {
    return insertContradiction(this.db, {
      factA,
      factB,
      resolution: opts.resolution,
      resolvedBy: this.agent,
      ...(opts.notes !== undefined ? { notes: opts.notes } : {}),
    });
  }

  /** Return every contradiction involving a given fact. */
  public contradictionsFor(uuid: FactUuid): ContradictionRow[] {
    return getContradictionsForFact(this.db, uuid);
  }

  /** List contradictions across the whole database. */
  public contradictions(
    opts: { unresolvedOnly?: boolean; limit?: number } = {},
  ): ContradictionRow[] {
    return listContradictions(this.db, opts);
  }

  /**
   * Permanently delete a fact (and its provenance — see ADR-0006). Irreversible.
   * Prefer {@link forget} for user-requested soft-deletes.
   */
  public purge(uuid: FactUuid): void {
    purgeFact(this.db, uuid);
  }

  /** Serialise the entire database to a `Uint8Array`. */
  public export(): Uint8Array {
    return this.db.serialize();
  }

  /**
   * Open a Mnemo database from a previously-exported byte buffer.
   *
   * Convenience wrapper around `openBytes()` + `Mnemo.open()`. The bytes are
   * materialised to a per-handle temp file behind the scenes (better-sqlite3
   * limitation) and cleaned up on `.close()`.
   */
  public static async import(
    bytes: Uint8Array,
    opts: { agent: string; embeddings?: EmbeddingAdapter },
  ): Promise<Mnemo> {
    if (opts.agent.length === 0) {
      throw new MnemoError('INVALID_ARGUMENT', 'Mnemo.import requires a non-empty `agent`');
    }
    const adapter = opts.embeddings ?? new MockAdapter();
    const db = await openBytes(bytes);
    const meta = db.meta();
    if (meta.embeddingDim !== adapter.dim) {
      db.close();
      throw new MnemoError(
        'EMBEDDING_DIM_MISMATCH',
        `imported file embedding_dim is ${meta.embeddingDim} but adapter '${adapter.model}' produces dim ${adapter.dim}`,
      );
    }
    return new Mnemo(db, meta, adapter, opts.agent);
  }

  /**
   * Low-level escape hatch. Use sparingly; file an issue if you reach for it.
   * @internal
   */
  public unsafeRawDatabase(): MnemoDatabase {
    return this.db;
  }

  /** Close the underlying file handle. Idempotent. */
  public async close(): Promise<void> {
    this.db.close();
  }
}

// ──────────────────────────────────────────────────────────────────────────

/** Handle on a single entity. Returned by `memory.entity(name)`. */
export class EntityHandle {
  constructor(
    private readonly db: MnemoDatabase,
    private readonly metaSnapshot: MnemoMeta,
    public readonly row: EntityRow,
    private readonly adapter: EmbeddingAdapter,
    private readonly agent: string,
  ) {}

  /** Convenience accessor. */
  public get uuid(): EntityUuid {
    return this.row.uuid;
  }

  /** Convenience accessor. */
  public get name(): string {
    return this.row.name;
  }

  /** List facts attached to this entity. */
  public facts(opts: ListFactsOptions = {}): FactRow[] {
    return listFactsByEntity(this.db, this.row.id, opts);
  }

  /** List episodes whose `actor` matches this entity's `name`. */
  public episodes(opts: Omit<ListEpisodesOptions, 'actor'> = {}): EpisodeRow[] {
    return listEpisodes(this.db, { ...opts, actor: this.row.name });
  }

  /**
   * Insert or reinforce a fact about this entity, using the SDK's embedding
   * adapter to embed the value.
   */
  public async assert(
    predicate: string,
    value: string,
    opts: { confidence?: number; skipEmbedding?: boolean } = {},
  ): Promise<FactUuid> {
    const valueEmbedding = opts.skipEmbedding ? null : await this.adapter.embed(value);
    return insertFact(this.db, this.metaSnapshot, {
      entityId: this.row.id,
      predicate,
      value,
      valueEmbedding,
      confidence: opts.confidence,
      agent: this.agent,
    });
  }
}

/** Handle on a single fact. Returned by `memory.fact(uuid)`. */
export class FactHandle {
  constructor(
    private readonly db: MnemoDatabase,
    public readonly row: FactRow,
  ) {}

  /** Convenience accessor. */
  public get uuid(): FactUuid {
    return this.row.uuid;
  }

  /** Convenience accessor. */
  public get status(): FactStatus {
    return this.row.status;
  }

  /** Return the full provenance chain. */
  public provenance(): ProvenanceRow[] {
    return getProvenance(this.db, this.row.id);
  }

  /** Re-read the underlying entity row. */
  public entity(): EntityRow | undefined {
    if (this.row.entity_id === null) return undefined;
    return this.db
      .prepare('SELECT * FROM entities WHERE id = ?')
      .get<EntityRow>(this.row.entity_id);
  }

  /** Re-read this fact from disk (catches concurrent updates). */
  public refresh(): FactRow | undefined {
    return getFact(this.db, this.row.uuid);
  }

  /**
   * Walk the `parent_id` chain of this fact, returning every revision
   * oldest-first. v0.x facts have no auto-versioning so the chain is usually
   * length 1.
   */
  public history(): FactRow[] {
    return getFactHistory(this.db, this.row.uuid);
  }
}

// ─── Re-exports from the engine, for typing convenience ─────────────────

export {
  LAIN_FAMILY,
  MnemoError,
  SCHEMA_VERSION,
  getEntityByName,
  getEntityByUuid,
  isMnemoError,
} from '@giid/lain-mnemo';
export type {
  AgentName,
  ContradictionResolution,
  ContradictionRow,
  EntityRow,
  EntityUuid,
  EpisodeRow,
  EpisodeUuid,
  FactRow,
  FactStatus,
  FactUuid,
  LainFamily,
  MnemoErrorCode,
  MnemoInitOptions,
  MnemoMeta,
  MnemoMetaKey,
  ProvenanceOperation,
  ProvenanceRow,
  RecallFilter,
  Runtime,
  SchemaVersion,
} from '@giid/lain-mnemo';

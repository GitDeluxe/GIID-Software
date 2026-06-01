/**
 * Shared type definitions for `@giid/lain-mnemo`.
 *
 * Brand types (nominal aliases) are used wherever an opaque identifier crosses
 * an API boundary, so a plain `string` cannot be passed where an `EntityUuid`
 * is expected.
 *
 * @packageDocumentation
 */

declare const brand: unique symbol;

/** Nominal alias factory — never instantiated, used for type narrowing only. */
export type Brand<T, B extends string> = T & { readonly [brand]: B };

/** UUIDv7 of an entity row. */
export type EntityUuid = Brand<string, 'EntityUuid'>;

/** UUIDv7 of an episode row. */
export type EpisodeUuid = Brand<string, 'EpisodeUuid'>;

/** UUIDv7 of a fact row. */
export type FactUuid = Brand<string, 'FactUuid'>;

/** Discriminating identifier for the actor recording a memory. */
export type AgentName = Brand<string, 'AgentName'>;

/**
 * Lifecycle states a `fact` row may carry.
 *
 * - `active` — currently believed.
 * - `contradicted` — superseded by a newer fact via a `contradictions` row.
 * - `retired` — explicitly retired by an agent without contradiction.
 * - `forgotten` — soft-deleted at the user's request.
 */
export type FactStatus = 'active' | 'contradicted' | 'retired' | 'forgotten';

/**
 * Operations recorded in the `provenance` audit table.
 */
export type ProvenanceOperation =
  | 'create'
  | 'reinforce'
  | 'contradict'
  | 'retire'
  | 'forget'
  | 'fork'
  | 'merge';

/**
 * The exhaustive set of keys the SDK manages in `mnemo_meta`. Consumers may
 * read/write additional keys, but those listed here are reserved.
 */
export type MnemoMetaKey =
  | 'schema_version'
  | 'embedding_model'
  | 'embedding_dim'
  | 'created_at'
  | 'mnemo_version'
  | 'lain_family';

/** Canonical Lain-family identifier embedded in every `.mnemo` file. */
export const LAIN_FAMILY = '@giid/lain-mnemo' as const;
export type LainFamily = typeof LAIN_FAMILY;

/** Current schema version this build understands. See ADR-0003. */
export const SCHEMA_VERSION = '1.0.0' as const;
export type SchemaVersion = typeof SCHEMA_VERSION;

/**
 * Read-only view of the metadata block. Returned by `MnemoDatabase.meta()`.
 */
export interface MnemoMeta {
  /** Schema version stored in the file, e.g. `"1.0.0"`. */
  schemaVersion: string;
  /** Embedding model identifier, e.g. `"nomic-embed-text"`. */
  embeddingModel: string;
  /** Embedding vector dimension, e.g. `768`. */
  embeddingDim: number;
  /** Timestamp at which the file was first initialised. */
  createdAt: string;
  /** SDK version that initialised the file. */
  mnemoVersion: string;
  /** Lain-family identifier — always `"@giid/lain-mnemo"` for Mnemo files. */
  lainFamily: LainFamily;
  /** Any non-reserved keys the user has stored. */
  custom: Record<string, string>;
}

/**
 * Init options accepted by `MnemoDatabase.open()` when creating a fresh file.
 */
export interface MnemoInitOptions {
  /** Embedding model name, written to `mnemo_meta.embedding_model`. */
  embeddingModel?: string;
  /** Embedding vector dimension, written to `mnemo_meta.embedding_dim`. */
  embeddingDim?: number;
  /** Mnemo SDK version, written to `mnemo_meta.mnemo_version`. */
  mnemoVersion?: string;
}

/** Default values applied when a fresh `.mnemo` is created without overrides. */
export const DEFAULT_INIT: Required<MnemoInitOptions> = {
  embeddingModel: 'nomic-embed-text',
  embeddingDim: 768,
  mnemoVersion: '0.1.0',
} as const;

/**
 * Node / Bun entry point for `@giid/lain-mnemo`.
 *
 * Selected automatically by the package `exports` map. Browser consumers get
 * `./index.browser.js` instead.
 *
 * @packageDocumentation
 */

import { MnemoDatabase, setSchemaDDL, setSchemaPragmas } from './db.js';
import { registerCosineSim } from './embeddings.js';
import { openNodeBackend } from './runtime/node.js';
import { SCHEMA_PRAGMAS, SCHEMA_SQL } from './schema.js';
import type { MnemoInitOptions } from './types.js';

setSchemaDDL(SCHEMA_SQL);
setSchemaPragmas(SCHEMA_PRAGMAS);

// ─── Re-exports ──────────────────────────────────────────────────────────

export { MnemoDatabase } from './db.js';
export type { BackendDatabase, BackendStatement } from './db.js';
export { MnemoError, isMnemoError } from './errors.js';
export type { MnemoErrorCode } from './errors.js';
export {
  cosineSimilarity,
  packEmbedding,
  registerCosineSim,
  unpackEmbedding,
} from './embeddings.js';
export { newEntityUuid, newEpisodeUuid, newFactUuid } from './ids.js';
export {
  DEFAULT_ENTITY_KIND,
  getEntityByName,
  getEntityByUuid,
  listEntities,
  upsertEntity,
} from './entities.js';
export type {
  EntityRow,
  ListEntitiesOptions,
  UpsertEntityInput,
} from './entities.js';
export {
  countEpisodes,
  getEpisode,
  insertEpisode,
  listEpisodes,
} from './episodes.js';
export type {
  EpisodeRow,
  InsertEpisodeInput,
  ListEpisodesOptions,
} from './episodes.js';
export {
  forgetFact,
  getFact,
  getFactHistory,
  insertFact,
  listFactsByEntity,
  purgeFact,
  retireFact,
} from './facts.js';
export type {
  FactRow,
  InsertFactInput,
  ListFactsOptions,
} from './facts.js';
export {
  getContradictionsForFact,
  insertContradiction,
  listContradictions,
} from './contradictions.js';
export type {
  ContradictionResolution,
  ContradictionRow,
  InsertContradictionInput,
  ListContradictionsOptions,
} from './contradictions.js';
export { getProvenance, logProvenance } from './provenance.js';
export type { LogProvenanceInput, ProvenanceRow } from './provenance.js';
export { recallEpisodes, recallFacts } from './recall.js';
export type {
  EpisodeRecallResult,
  FactRecallResult,
  RecallFilter,
  RecallOptions,
} from './recall.js';
export { RUNTIME, detectRuntime, HAS_NATIVE_BACKEND } from './runtime/detect.js';
export type { Runtime } from './runtime/detect.js';
export {
  DEFAULT_INIT,
  LAIN_FAMILY,
  SCHEMA_VERSION,
} from './types.js';
export type {
  AgentName,
  Brand,
  EntityUuid,
  EpisodeUuid,
  FactStatus,
  FactUuid,
  LainFamily,
  MnemoInitOptions,
  MnemoMeta,
  MnemoMetaKey,
  ProvenanceOperation,
  SchemaVersion,
} from './types.js';

// ─── Convenience opener ──────────────────────────────────────────────────

/**
 * Open a Mnemo database on the local filesystem.
 *
 * Convenience wrapper that:
 *
 *  1. Wires the Node backend (`better-sqlite3`).
 *  2. Registers the `cosine_sim` SQL function using the file's `embedding_dim`.
 *
 * @param path  Filesystem path to the `.mnemo` file. Use `":memory:"` for an
 *              ephemeral in-memory database.
 * @param init  Init options used only when the file is freshly created.
 *
 * @example
 * ```ts
 * import { openFile } from '@giid/lain-mnemo';
 *
 * const db = await openFile('./greg.mnemo');
 * const meta = db.meta();
 * console.log(meta.embeddingModel, meta.embeddingDim);
 * db.close();
 * ```
 */
export async function openFile(path: string, init: MnemoInitOptions = {}): Promise<MnemoDatabase> {
  const db = await MnemoDatabase.open(
    openNodeBackend,
    path === ':memory:' ? { kind: 'memory' } : { kind: 'path', path },
    init,
  );
  // Wire cosine_sim using the file's authoritative dim.
  registerCosineSim(db, db.meta().embeddingDim);
  return db;
}

/**
 * Open a Mnemo database from an in-memory byte buffer (e.g. an export, a
 * download, an `<input type=file>` upload).
 *
 * Under the hood the bytes are materialised to a per-handle temp directory
 * (cleaned up on `.close()`) because better-sqlite3 has no from-bytes
 * constructor. The temp materialisation is unencrypted — use `age`/`gpg` at
 * the outer layer if you need at-rest privacy for the bytes themselves.
 */
export async function openBytes(
  bytes: Uint8Array,
  init: MnemoInitOptions = {},
): Promise<MnemoDatabase> {
  const db = await MnemoDatabase.open(openNodeBackend, { kind: 'bytes', bytes }, init);
  registerCosineSim(db, db.meta().embeddingDim);
  return db;
}

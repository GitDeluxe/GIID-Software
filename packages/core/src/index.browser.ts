/**
 * Browser / Deno / Edge entry point for `@giid/lain-mnemo`.
 *
 * Selected automatically by the package `exports` map. Node consumers get
 * `./index.node.js` instead.
 *
 * @packageDocumentation
 */

import { MnemoDatabase, setSchemaDDL, setSchemaPragmas } from './db.js';
import { registerCosineSim } from './embeddings.js';
import { type BrowserBackendOptions, openBrowserBackend } from './runtime/browser.js';
import { SCHEMA_PRAGMAS, SCHEMA_SQL } from './schema.js';
import type { MnemoInitOptions } from './types.js';

setSchemaDDL(SCHEMA_SQL);
setSchemaPragmas(SCHEMA_PRAGMAS);

// ─── Re-exports (mirror of index.node.ts) ────────────────────────────────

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

// ─── Convenience openers ─────────────────────────────────────────────────

/**
 * Open a fresh in-memory Mnemo database in the browser.
 *
 * @param init      Init options applied at creation time.
 * @param browser   Optional sql.js loader settings (e.g. self-hosted wasm).
 */
export async function openMemory(
  init: MnemoInitOptions = {},
  browser: BrowserBackendOptions = {},
): Promise<MnemoDatabase> {
  const opener = openBrowserBackend(browser);
  const db = await MnemoDatabase.open(opener, { kind: 'memory' }, init);
  registerCosineSim(db, db.meta().embeddingDim);
  return db;
}

/**
 * Open an existing `.mnemo` byte stream (e.g. from a `<input type="file">`).
 *
 * @param bytes     The raw file contents.
 * @param browser   Optional sql.js loader settings.
 */
export async function openBytes(
  bytes: Uint8Array,
  browser: BrowserBackendOptions = {},
): Promise<MnemoDatabase> {
  const opener = openBrowserBackend(browser);
  const db = await MnemoDatabase.open(opener, { kind: 'bytes', bytes });
  registerCosineSim(db, db.meta().embeddingDim);
  return db;
}

export type { BrowserBackendOptions } from './runtime/browser.js';

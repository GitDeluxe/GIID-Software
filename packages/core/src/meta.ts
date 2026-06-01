/**
 * Read, seed and validate the `mnemo_meta` table.
 *
 * The metadata block is the **magic header** of a `.mnemo` file. Before any
 * higher-level operation, the SDK checks:
 *
 *  1. The `mnemo_meta` table exists.
 *  2. `lain_family` matches `@giid/lain-mnemo`.
 *  3. `schema_version` is compatible with this SDK (semver, see ADR-0003).
 *  4. `embedding_dim` parses as a positive integer.
 *
 * Any failure throws a typed `MnemoError`.
 *
 * @packageDocumentation
 */

import type { BackendDatabase } from './db.js';
import { MnemoError } from './errors.js';
import { LAIN_FAMILY, type LainFamily, type MnemoMeta, SCHEMA_VERSION } from './types.js';

/** Keys the SDK manages itself; anything else falls into `custom`. */
const RESERVED_KEYS = new Set([
  'schema_version',
  'embedding_model',
  'embedding_dim',
  'created_at',
  'mnemo_version',
  'lain_family',
]);

/**
 * Read the full metadata block as a typed object. Throws if reserved keys are
 * missing or malformed.
 */
export function readMeta(backend: BackendDatabase): MnemoMeta {
  const rows = backend.prepare('SELECT key, value FROM mnemo_meta').all<{
    key: string;
    value: string;
  }>();

  const map = new Map<string, string>(rows.map((r) => [r.key, r.value]));

  const schemaVersion = required(map, 'schema_version');
  const embeddingModel = required(map, 'embedding_model');
  const embeddingDimStr = required(map, 'embedding_dim');
  const createdAt = required(map, 'created_at');
  const mnemoVersion = required(map, 'mnemo_version');
  const lainFamily = required(map, 'lain_family');

  const embeddingDim = Number.parseInt(embeddingDimStr, 10);
  if (!Number.isFinite(embeddingDim) || embeddingDim <= 0) {
    throw new MnemoError(
      'NOT_A_MNEMO_FILE',
      `mnemo_meta.embedding_dim is not a positive integer (got ${JSON.stringify(embeddingDimStr)})`,
    );
  }

  if (lainFamily !== LAIN_FAMILY) {
    throw new MnemoError(
      'LAIN_FAMILY_MISMATCH',
      `file belongs to lain-family ${JSON.stringify(lainFamily)}, this SDK reads ${JSON.stringify(LAIN_FAMILY)}`,
    );
  }

  const custom: Record<string, string> = {};
  for (const [k, v] of map) {
    if (!RESERVED_KEYS.has(k)) custom[k] = v;
  }

  return {
    schemaVersion,
    embeddingModel,
    embeddingDim,
    createdAt,
    mnemoVersion,
    lainFamily: lainFamily as LainFamily,
    custom,
  };
}

/**
 * Write a fresh metadata block. Called once, at database initialisation, by
 * `MnemoDatabase.open()` when the file was just created.
 */
export function seedMeta(backend: BackendDatabase, meta: MnemoMeta): void {
  const stmt = backend.prepare('INSERT OR REPLACE INTO mnemo_meta (key, value) VALUES (?, ?)');

  const writes: Array<[string, string]> = [
    ['schema_version', meta.schemaVersion],
    ['embedding_model', meta.embeddingModel],
    ['embedding_dim', String(meta.embeddingDim)],
    ['created_at', meta.createdAt],
    ['mnemo_version', meta.mnemoVersion],
    ['lain_family', meta.lainFamily],
  ];

  for (const [k, v] of writes) stmt.run(k, v);
  for (const [k, v] of Object.entries(meta.custom)) {
    if (RESERVED_KEYS.has(k)) {
      throw new MnemoError(
        'INVALID_ARGUMENT',
        `cannot write reserved key ${JSON.stringify(k)} via meta.custom`,
      );
    }
    stmt.run(k, v);
  }
}

/**
 * Validate an existing `.mnemo` file's metadata against the SDK's expectations.
 * Called every time `MnemoDatabase.open()` is asked to open an existing file.
 *
 * @throws {MnemoError} `NOT_A_MNEMO_FILE` if `mnemo_meta` is missing rows.
 * @throws {MnemoError} `LAIN_FAMILY_MISMATCH` if not a Mnemo file.
 * @throws {MnemoError} `SCHEMA_MISMATCH` if the version is incompatible.
 */
export function validateMeta(backend: BackendDatabase): MnemoMeta {
  const meta = readMeta(backend);
  assertSchemaCompatible(meta.schemaVersion);
  return meta;
}

/**
 * Compare the file's schema version against this SDK's compile-time
 * `SCHEMA_VERSION`. The semantics are documented in ADR-0003.
 *
 * @throws {MnemoError} `SCHEMA_MISMATCH` when the file cannot safely be opened.
 */
export function assertSchemaCompatible(fileVersion: string): void {
  const file = parseSemver(fileVersion);
  const sdk = parseSemver(SCHEMA_VERSION);

  if (file.major !== sdk.major) {
    throw new MnemoError(
      'SCHEMA_MISMATCH',
      `schema major version mismatch (file: ${fileVersion}, sdk: ${SCHEMA_VERSION}). Run 'mnemo migrate' to upgrade.`,
    );
  }

  if (file.minor > sdk.minor) {
    throw new MnemoError(
      'SCHEMA_MISMATCH',
      `file uses a newer minor schema (file: ${fileVersion}, sdk: ${SCHEMA_VERSION}). Upgrade @giid/lain-mnemo to read it.`,
    );
  }

  // file.minor < sdk.minor → SDK can read the file (forward-only). Patch
  // differences are silent.
}

// ─── helpers ──────────────────────────────────────────────────────────────

function required(map: Map<string, string>, key: string): string {
  const v = map.get(key);
  if (v === undefined || v === '') {
    throw new MnemoError(
      'NOT_A_MNEMO_FILE',
      `mnemo_meta is missing required key ${JSON.stringify(key)}`,
    );
  }
  return v;
}

interface Semver {
  major: number;
  minor: number;
  patch: number;
}

function parseSemver(v: string): Semver {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v);
  if (m === null) {
    throw new MnemoError('SCHEMA_MISMATCH', `invalid schema version: ${JSON.stringify(v)}`);
  }
  // SAFETY: regex guarantees three numeric capture groups.
  return {
    major: Number.parseInt(m[1] as string, 10),
    minor: Number.parseInt(m[2] as string, 10),
    patch: Number.parseInt(m[3] as string, 10),
  };
}

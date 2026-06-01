/**
 * Backend-agnostic database interface.
 *
 * Each runtime ships an implementation of `BackendDatabase`. The
 * `MnemoDatabase` class consumes one of them through this interface, so the
 * public surface stays runtime-independent. See ADR-0002.
 *
 * @packageDocumentation
 */

import { MnemoError } from './errors.js';
import { readMeta, seedMeta, validateMeta } from './meta.js';
import {
  DEFAULT_INIT,
  LAIN_FAMILY,
  type MnemoInitOptions,
  type MnemoMeta,
  SCHEMA_VERSION,
} from './types.js';

/**
 * A prepared statement, runtime-agnostic. Methods are sync to match the
 * better-sqlite3 ergonomics; the browser adapter wraps sql.js to honour the
 * same shape.
 */
export interface BackendStatement {
  /** Run the statement and return `lastInsertRowid` / `changes`. */
  run(...params: readonly unknown[]): { changes: number; lastInsertRowid: number | bigint };
  /** Return the first matching row or `undefined`. */
  get<T = Record<string, unknown>>(...params: readonly unknown[]): T | undefined;
  /** Return every matching row. */
  all<T = Record<string, unknown>>(...params: readonly unknown[]): T[];
}

/**
 * Minimum SQLite backend contract `MnemoDatabase` depends on.
 *
 * Implementations live under `./runtime/<name>.ts`.
 */
export interface BackendDatabase {
  /** Execute a SQL script for side-effects (no results returned). */
  exec(sql: string): void;
  /** Prepare a statement once for repeated execution. */
  prepare(sql: string): BackendStatement;
  /** Register a user-defined deterministic SQL function. */
  registerFunction(
    name: string,
    arity: number,
    impl: (...args: readonly unknown[]) => unknown,
  ): void;
  /** Run `fn` inside a transaction; commits on success, rolls back on throw. */
  transaction<T>(fn: () => T): T;
  /** Serialise the database to a `Uint8Array` (the raw SQLite file bytes). */
  serialize(): Uint8Array;
  /** Close the underlying handle. Idempotent. */
  close(): void;
  /** Diagnostic label for telemetry. */
  readonly kind: 'better-sqlite3' | 'sql.js';
}

/**
 * Factory signature each runtime adapter exports.
 *
 * `source` is interpreted by the adapter:
 *   - Node: a filesystem path, or the literal `':memory:'`.
 *   - Browser: a `Uint8Array` of an existing `.mnemo` file, or `undefined`
 *     for a fresh in-memory database.
 */
export type BackendOpener = (source: BackendOpenSource) => Promise<BackendDatabase>;

/** Discriminated union of opener inputs. */
export type BackendOpenSource =
  | { kind: 'path'; path: string }
  | { kind: 'memory' }
  | { kind: 'bytes'; bytes: Uint8Array };

// ──────────────────────────────────────────────────────────────────────────

/**
 * High-level handle on a `.mnemo` file.
 *
 * `MnemoDatabase` is the lowest layer the public SDK (`@giid/lain-mnemo-client`)
 * builds upon. End users should usually consume the fluent `Mnemo` class from
 * the client package instead of this one.
 */
export class MnemoDatabase {
  private readonly backend: BackendDatabase;
  private closed = false;

  private constructor(backend: BackendDatabase) {
    this.backend = backend;
  }

  /**
   * Open an existing `.mnemo` file or create a fresh one if it is empty / new.
   *
   * @param opener   The runtime-specific backend factory.
   * @param source   Where to load the bytes from.
   * @param init     Init options used only when the database is freshly created.
   *
   * @throws {MnemoError} `LAIN_FAMILY_MISMATCH` if the file belongs to another
   *   Lain module.
   * @throws {MnemoError} `SCHEMA_MISMATCH` if the file's schema version is
   *   incompatible.
   */
  public static async open(
    opener: BackendOpener,
    source: BackendOpenSource,
    init: MnemoInitOptions = {},
  ): Promise<MnemoDatabase> {
    const backend = await opener(source);

    // Apply connection-level PRAGMAs (WAL, foreign_keys, …) outside any
    // transaction; PRAGMAs that change persistent settings are silently
    // no-op inside transactions.
    backend.exec(SCHEMA_PRAGMAS());

    // Detect whether this is a brand-new database (no mnemo_meta yet).
    const hasMeta = MnemoDatabase.hasMetaTable(backend);

    if (!hasMeta) {
      MnemoDatabase.bootstrap(backend, init);
    } else {
      validateMeta(backend);
    }

    return new MnemoDatabase(backend);
  }

  /**
   * Read the metadata block.
   */
  public meta(): MnemoMeta {
    this.assertOpen();
    return readMeta(this.backend);
  }

  /**
   * Run a SQL string for side-effects. Intended for migrations and admin
   * scripts only — prefer prepared statements for hot paths.
   */
  public exec(sql: string): void {
    this.assertOpen();
    this.backend.exec(sql);
  }

  /**
   * Prepare a statement. Identical semantics to better-sqlite3's `prepare()`,
   * even when the underlying backend is sql.js.
   */
  public prepare(sql: string): BackendStatement {
    this.assertOpen();
    return this.backend.prepare(sql);
  }

  /**
   * Run `fn` inside a transaction.
   */
  public transaction<T>(fn: () => T): T {
    this.assertOpen();
    return this.backend.transaction(fn);
  }

  /**
   * Serialise the database to the raw `.mnemo` byte stream. Useful for
   * `memory.export()`, browser-side downloads and round-trip tests.
   */
  public serialize(): Uint8Array {
    this.assertOpen();
    return this.backend.serialize();
  }

  /**
   * Register a user-defined SQL function on the underlying backend. Used by
   * the entry points to wire `cosine_sim` after open; consumers may register
   * their own functions too, but should namespace them (e.g. `myapp_foo`) to
   * avoid collisions with future built-ins.
   */
  public registerFunction(
    name: string,
    arity: number,
    impl: (...args: readonly unknown[]) => unknown,
  ): void {
    this.assertOpen();
    this.backend.registerFunction(name, arity, impl);
  }

  /**
   * Diagnostic helper exposing the backend label for telemetry / debug.
   */
  public backendKind(): BackendDatabase['kind'] {
    return this.backend.kind;
  }

  /** Close the underlying handle. Idempotent — calling twice is a no-op. */
  public close(): void {
    if (this.closed) return;
    this.backend.close();
    this.closed = true;
  }

  // ─── Private helpers ────────────────────────────────────────────────

  private static hasMetaTable(backend: BackendDatabase): boolean {
    const row = backend
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'mnemo_meta'")
      .get<{ name: string }>();
    return row !== undefined;
  }

  private static bootstrap(backend: BackendDatabase, init: MnemoInitOptions): void {
    // Strip `undefined` keys before merging — JS spread otherwise replaces
    // a default with `undefined`, which would NOT-NULL-violate mnemo_meta.
    const cleanInit: MnemoInitOptions = {};
    for (const [k, v] of Object.entries(init)) {
      if (v !== undefined) (cleanInit as Record<string, unknown>)[k] = v;
    }
    const opts = { ...DEFAULT_INIT, ...cleanInit };
    backend.transaction(() => {
      // We import the schema string lazily so the SQL file can stay external
      // (and reusable by tooling that wants to read it stand-alone).
      // The actual string is injected by the runtime entry points — see
      // `./runtime/node.ts` and `./runtime/browser.ts`.
      backend.exec(SCHEMA_DDL());
      seedMeta(backend, {
        schemaVersion: SCHEMA_VERSION,
        embeddingModel: opts.embeddingModel,
        embeddingDim: opts.embeddingDim,
        createdAt: new Date().toISOString(),
        mnemoVersion: opts.mnemoVersion,
        lainFamily: LAIN_FAMILY,
        custom: {},
      });
    });
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new MnemoError('INTERNAL_ERROR', 'database handle is already closed');
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────

/**
 * The schema DDL is loaded from `schema.sql` at build time. Runtime entries
 * (`index.node.ts`, `index.browser.ts`) call `setSchemaDDL()` with the file
 * contents — this avoids forcing every consumer to handle filesystem reads.
 */
let _schemaDDL: string | null = null;
let _schemaPragmas: string | null = null;

/** @internal — called by runtime entry points. */
export function setSchemaDDL(ddl: string): void {
  _schemaDDL = ddl;
}

/** @internal — called by runtime entry points. */
export function setSchemaPragmas(pragmas: string): void {
  _schemaPragmas = pragmas;
}

/** @internal */
function SCHEMA_DDL(): string {
  if (_schemaDDL === null) {
    throw new MnemoError(
      'INTERNAL_ERROR',
      'schema DDL not initialised — entry point must call setSchemaDDL()',
    );
  }
  return _schemaDDL;
}

/** @internal */
function SCHEMA_PRAGMAS(): string {
  if (_schemaPragmas === null) {
    throw new MnemoError(
      'INTERNAL_ERROR',
      'schema pragmas not initialised — entry point must call setSchemaPragmas()',
    );
  }
  return _schemaPragmas;
}

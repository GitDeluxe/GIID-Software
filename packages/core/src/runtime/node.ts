/**
 * Node / Bun runtime adapter — wraps `better-sqlite3`.
 *
 * This module is **not** safe to import from a browser bundle. The package
 * `exports` map routes browser consumers to `./browser.ts` instead.
 *
 * @packageDocumentation
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import type { BackendDatabase, BackendOpenSource, BackendStatement } from '../db.js';
import { MnemoError } from '../errors.js';

/**
 * Lazy default-import of better-sqlite3. Marked as an `optionalDependency`
 * because Deno / Bun users with a different SQLite binding can route around
 * us.
 */
async function loadBetterSqlite3(): Promise<typeof Database> {
  try {
    const mod = await import('better-sqlite3');
    // ESM compat: some CJS-interop layers expose the constructor at `.default`,
    // others at the module root.
    return ('default' in mod ? mod.default : mod) as unknown as typeof Database;
  } catch (cause) {
    throw new MnemoError(
      'UNSUPPORTED_RUNTIME',
      'better-sqlite3 is not installed. Run `pnpm add better-sqlite3` in your project.',
      cause,
    );
  }
}

/**
 * Open a SQLite database in the Node/Bun runtime.
 *
 * @internal — exposed via `index.node.ts` only.
 */
export async function openNodeBackend(source: BackendOpenSource): Promise<BackendDatabase> {
  const BetterSqlite3 = await loadBetterSqlite3();

  let db: Database.Database;
  let tempDir: string | null = null;
  switch (source.kind) {
    case 'path':
      db = new BetterSqlite3(source.path);
      break;
    case 'memory':
      db = new BetterSqlite3(':memory:');
      break;
    case 'bytes': {
      // better-sqlite3 doesn't have a from-bytes constructor in the public API.
      // Workaround: materialise to a temp file and clean it up when the
      // handle closes. The OS dir is fine; we don't promise filesystem
      // privacy for the temp materialisation (use age/gpg for that — outer
      // layer concern).
      tempDir = mkdtempSync(join(tmpdir(), 'mnemo-import-'));
      const tmpPath = join(tempDir, 'imported.mnemo');
      writeFileSync(tmpPath, source.bytes);
      db = new BetterSqlite3(tmpPath);
      break;
    }
  }

  return new NodeBackend(db, tempDir);
}

class NodeBackend implements BackendDatabase {
  public readonly kind = 'better-sqlite3' as const;
  private closed = false;

  constructor(
    private readonly db: Database.Database,
    /** Temp directory to nuke on close, if one was created for byte-import. */
    private readonly tempDir: string | null = null,
  ) {}

  public exec(sql: string): void {
    this.assertOpen();
    try {
      this.db.exec(sql);
    } catch (cause) {
      throw new MnemoError('SQL_ERROR', `exec failed: ${(cause as Error).message}`, cause);
    }
  }

  public prepare(sql: string): BackendStatement {
    this.assertOpen();
    let stmt: Database.Statement;
    try {
      stmt = this.db.prepare(sql);
    } catch (cause) {
      throw new MnemoError('SQL_ERROR', `prepare failed: ${(cause as Error).message}`, cause);
    }
    return new NodeStatement(stmt);
  }

  public registerFunction(
    name: string,
    arity: number,
    impl: (...args: readonly unknown[]) => unknown,
  ): void {
    this.assertOpen();
    // better-sqlite3 reads `fn.length` to infer arity when `varargs: false`.
    // Our impl is variadic (length=0), so we synthesise a fixed-arity wrapper.
    const wrapper = makeFixedArity(arity, (...args) => {
      const result = impl(...args);
      return result === undefined ? null : (result as Database.SqliteParameter);
    });
    this.db.function(name, { deterministic: true, varargs: false }, wrapper);
  }

  public transaction<T>(fn: () => T): T {
    this.assertOpen();
    return this.db.transaction(fn)();
  }

  public serialize(): Uint8Array {
    this.assertOpen();
    const buf = this.db.serialize();
    // better-sqlite3 returns a Node Buffer; coerce to plain Uint8Array so the
    // public API is runtime-uniform.
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  public close(): void {
    if (this.closed) return;
    this.db.close();
    this.closed = true;
    if (this.tempDir !== null) {
      try {
        rmSync(this.tempDir, { recursive: true, force: true });
      } catch {
        // Best-effort: temp cleanup failure is not user-actionable.
      }
    }
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new MnemoError('INTERNAL_ERROR', 'backend handle is already closed');
    }
  }
}

/**
 * Build a wrapper whose `Function.length` matches `arity`, so libraries that
 * introspect `fn.length` (better-sqlite3, others) infer the right signature.
 *
 * Implemented via `Object.defineProperty` rather than `new Function(...)` —
 * CLAUDE.md §9 forbids the Function constructor (security policy). The
 * `length` property is writable=false but configurable=true on every modern
 * JS engine, so redefinition succeeds.
 */
function makeFixedArity(
  arity: number,
  impl: (...args: unknown[]) => unknown,
): (...args: unknown[]) => unknown {
  if (arity < 0 || arity > 32 || !Number.isInteger(arity)) {
    throw new MnemoError(
      'INVALID_ARGUMENT',
      `unsupported SQL function arity ${arity} (must be 0..32)`,
    );
  }
  const wrapper = (...args: unknown[]): unknown => impl(...args);
  Object.defineProperty(wrapper, 'length', { value: arity, configurable: true });
  return wrapper;
}

class NodeStatement implements BackendStatement {
  constructor(private readonly stmt: Database.Statement) {}

  public run(...params: readonly unknown[]): { changes: number; lastInsertRowid: number | bigint } {
    const info = this.stmt.run(...(params as Database.SqliteParameter[]));
    return {
      changes: info.changes,
      lastInsertRowid: info.lastInsertRowid,
    };
  }

  public get<T = Record<string, unknown>>(...params: readonly unknown[]): T | undefined {
    return this.stmt.get(...(params as Database.SqliteParameter[])) as T | undefined;
  }

  public all<T = Record<string, unknown>>(...params: readonly unknown[]): T[] {
    return this.stmt.all(...(params as Database.SqliteParameter[])) as T[];
  }
}

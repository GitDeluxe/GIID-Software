/**
 * Browser / Deno / Edge runtime adapter — wraps `sql.js` (WASM).
 *
 * Loading sql.js is async (the WASM bundle must be fetched). We expose an
 * opener that resolves the wasm location through a user-supplied locator, with
 * a sane default that pulls from the npm CDN.
 *
 * @packageDocumentation
 */

import type initSqlJs from 'sql.js';
import type { BackendDatabase, BackendOpenSource, BackendStatement } from '../db.js';
import { MnemoError } from '../errors.js';

/**
 * Where to fetch the sql.js WASM blob from. Override this for bundlers that
 * inline the wasm or applications that host their own copy.
 */
export interface BrowserBackendOptions {
  /**
   * `locateFile` callback forwarded to sql.js. Default: load from the official
   * sql.js CDN at jsDelivr. In production, ship your own copy and override.
   */
  locateFile?: (file: string) => string;
}

let cachedSqlJs: Awaited<ReturnType<typeof initSqlJs>> | null = null;

async function loadSqlJs(
  opts: BrowserBackendOptions,
): Promise<Awaited<ReturnType<typeof initSqlJs>>> {
  if (cachedSqlJs !== null) return cachedSqlJs;

  let init: typeof initSqlJs;
  try {
    const mod = await import('sql.js');
    init = ('default' in mod ? mod.default : mod) as typeof initSqlJs;
  } catch (cause) {
    throw new MnemoError(
      'UNSUPPORTED_RUNTIME',
      'sql.js is not installed. Run `pnpm add sql.js` in your project.',
      cause,
    );
  }

  cachedSqlJs = await init({
    locateFile:
      opts.locateFile ??
      ((file: string) => `https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/${file}`),
  });
  return cachedSqlJs;
}

/**
 * Open a SQLite database in the browser runtime.
 *
 * @internal — exposed via `index.browser.ts` only.
 */
export function openBrowserBackend(
  opts: BrowserBackendOptions = {},
): (source: BackendOpenSource) => Promise<BackendDatabase> {
  return async (source) => {
    const SQL = await loadSqlJs(opts);
    let db: InstanceType<typeof SQL.Database>;

    switch (source.kind) {
      case 'memory':
        db = new SQL.Database();
        break;
      case 'bytes':
        db = new SQL.Database(source.bytes);
        break;
      case 'path':
        throw new MnemoError(
          'UNSUPPORTED_RUNTIME',
          'opening from a path is not supported in the browser backend. Pass bytes instead.',
        );
    }

    return new BrowserBackend(db);
  };
}

class BrowserBackend implements BackendDatabase {
  public readonly kind = 'sql.js' as const;
  private closed = false;

  constructor(
    private readonly db: InstanceType<Awaited<ReturnType<typeof initSqlJs>>['Database']>,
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
    let stmt: ReturnType<typeof this.db.prepare>;
    try {
      stmt = this.db.prepare(sql);
    } catch (cause) {
      throw new MnemoError('SQL_ERROR', `prepare failed: ${(cause as Error).message}`, cause);
    }
    return new BrowserStatement(stmt);
  }

  public registerFunction(
    name: string,
    arity: number,
    impl: (...args: readonly unknown[]) => unknown,
  ): void {
    this.assertOpen();
    // sql.js `create_function` does not enforce arity; we do.
    this.db.create_function(name, (...args: unknown[]) => {
      if (args.length !== arity) {
        throw new MnemoError(
          'INVALID_ARGUMENT',
          `SQL function ${name} expects ${arity} args, got ${args.length}`,
        );
      }
      const result = impl(...args);
      return result === undefined ? null : result;
    });
  }

  public transaction<T>(fn: () => T): T {
    this.assertOpen();
    this.db.exec('BEGIN');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // swallow — original error is more useful
      }
      throw e;
    }
  }

  public serialize(): Uint8Array {
    this.assertOpen();
    return this.db.export();
  }

  public close(): void {
    if (this.closed) return;
    this.db.close();
    this.closed = true;
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new MnemoError('INTERNAL_ERROR', 'backend handle is already closed');
    }
  }
}

class BrowserStatement implements BackendStatement {
  // biome-ignore lint/suspicious/noExplicitAny: sql.js statement type is not exported cleanly.
  constructor(private readonly stmt: any) {}

  public run(...params: readonly unknown[]): { changes: number; lastInsertRowid: number | bigint } {
    this.stmt.bind(params as unknown[]);
    this.stmt.step();
    this.stmt.reset();
    // sql.js doesn't surface changes/lastInsertRowid directly on Statement; the
    // Database object does. Higher layers that need these should fetch them via
    // `SELECT changes(), last_insert_rowid()`.
    return { changes: 0, lastInsertRowid: 0 };
  }

  public get<T = Record<string, unknown>>(...params: readonly unknown[]): T | undefined {
    this.stmt.bind(params as unknown[]);
    if (!this.stmt.step()) {
      this.stmt.reset();
      return undefined;
    }
    const row = this.stmt.getAsObject() as T;
    this.stmt.reset();
    return row;
  }

  public all<T = Record<string, unknown>>(...params: readonly unknown[]): T[] {
    this.stmt.bind(params as unknown[]);
    const rows: T[] = [];
    while (this.stmt.step()) {
      rows.push(this.stmt.getAsObject() as T);
    }
    this.stmt.reset();
    return rows;
  }
}

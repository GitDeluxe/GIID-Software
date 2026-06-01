/**
 * Embedded HTTP server for `mnemo inspect`.
 *
 * Serves:
 *   - GET /                      → the bundled Inspector SPA (HTML + JS + CSS)
 *   - GET /api/meta              → meta block
 *   - GET /api/stats             → counts + aggregates
 *   - GET /api/entities          → list entities (?kind=, ?limit=, ?offset=)
 *   - GET /api/episodes          → list episodes (?actor=, ?agent=, ?limit=, ?offset=)
 *   - GET /api/facts             → list facts (?entity=, ?status=, ?limit=)
 *   - GET /api/facts/:uuid       → fact + entity + provenance + history
 *   - GET /api/contradictions    → list contradictions (?unresolved_only=1, ?limit=)
 *   - GET /api/audit             → provenance audit trail (?agent=, ?operation=, ?limit=)
 *   - POST /api/sql              → run a read-only SELECT/CTE (body: { sql, params? })
 *
 * Read-only by default — every write endpoint is intentionally absent until a
 * future `--write` flag explicitly opts in (CDC §9).
 *
 * Zero deps: Node's built-in `http` module only.
 *
 * @packageDocumentation
 */

import { readFileSync } from 'node:fs';
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';
import { dirname, join, resolve as pathResolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Mnemo } from '@giid/lain-mnemo-client';

interface InspectorServerOptions {
  memory: Mnemo;
  port?: number;
  host?: string;
}

interface InspectorServerHandle {
  url: string;
  close(): Promise<void>;
}

/** Start the inspector HTTP server. Returns once it is listening. */
export async function startInspectorServer(
  opts: InspectorServerOptions,
): Promise<InspectorServerHandle> {
  const memory = opts.memory;
  const host = opts.host ?? '127.0.0.1';
  const port = opts.port ?? 7777;

  const server = createServer((req, res) => {
    handle(req, res, memory).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      writeJson(res, 500, { error: 'internal', message: msg });
    });
  });

  await new Promise<void>((resolveP, rejectP) => {
    server.once('error', rejectP);
    server.listen(port, host, () => resolveP());
  });

  return {
    url: `http://${host}:${port}`,
    async close() {
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}

// ─── Routing ──────────────────────────────────────────────────────────────

async function handle(req: IncomingMessage, res: ServerResponse, memory: Mnemo): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const method = req.method ?? 'GET';

  // CORS (the SPA is served from the same origin, but useful for fetch in DevTools).
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  // Static: serve the SPA.
  if (method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return serveStatic(res, 'index.html', 'text/html; charset=utf-8');
  }
  if (method === 'GET' && url.pathname === '/inspector.css') {
    return serveStatic(res, 'inspector.css', 'text/css');
  }
  if (method === 'GET' && url.pathname === '/inspector.js') {
    return serveStatic(res, 'inspector.js', 'application/javascript');
  }

  // API.
  if (method === 'GET' && url.pathname === '/api/meta') {
    return writeJson(res, 200, memory.describe());
  }

  if (method === 'GET' && url.pathname === '/api/stats') {
    const raw = memory.unsafeRawDatabase();
    const count = (t: string): number =>
      raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get<{ n: number }>()?.n ?? 0;
    return writeJson(res, 200, {
      meta: memory.describe(),
      counts: {
        entities: count('entities'),
        episodes: count('episodes'),
        facts: count('facts'),
        provenance: count('provenance'),
        contradictions: count('contradictions'),
      },
      agents: raw
        .prepare(
          'SELECT agent, COUNT(*) AS n FROM episodes GROUP BY agent ORDER BY n DESC LIMIT 10',
        )
        .all(),
      factsByStatus: raw
        .prepare('SELECT status, COUNT(*) AS n FROM facts GROUP BY status ORDER BY n DESC')
        .all(),
    });
  }

  if (method === 'GET' && url.pathname === '/api/entities') {
    const limit = clampInt(url.searchParams.get('limit'), 100, 1, 1000);
    const offset = clampInt(url.searchParams.get('offset'), 0, 0, Number.MAX_SAFE_INTEGER);
    const kind = url.searchParams.get('kind');
    const rows = memory.entities(kind === null ? { limit } : { limit, kind });
    return writeJson(res, 200, { count: rows.length, offset, rows });
  }

  if (method === 'GET' && url.pathname === '/api/episodes') {
    const limit = clampInt(url.searchParams.get('limit'), 100, 1, 1000);
    const offset = clampInt(url.searchParams.get('offset'), 0, 0, Number.MAX_SAFE_INTEGER);
    const actor = url.searchParams.get('actor');
    const agent = url.searchParams.get('agent');
    const rows = memory.episodes({
      limit,
      offset,
      ...(actor !== null ? { actor } : {}),
      ...(agent !== null ? { agent } : {}),
    });
    // Embeddings are huge — strip them from the API response.
    const stripped = rows.map(({ embedding: _e, ...rest }) => rest);
    return writeJson(res, 200, { count: rows.length, offset, rows: stripped });
  }

  if (method === 'GET' && url.pathname === '/api/facts') {
    const entity = url.searchParams.get('entity');
    const predicate = url.searchParams.get('predicate');
    const status = url.searchParams.get('status') ?? 'active';
    const limit = clampInt(url.searchParams.get('limit'), 100, 1, 1000);

    const raw = memory.unsafeRawDatabase();
    const where: string[] = [];
    const params: unknown[] = [];
    if (status !== '*') {
      where.push('f.status = ?');
      params.push(status);
    }
    if (predicate !== null) {
      where.push('f.predicate = ?');
      params.push(predicate);
    }
    if (entity !== null) {
      where.push('e.name = ?');
      params.push(entity);
    }
    const whereSql = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`;
    const rows = raw
      .prepare(
        `SELECT f.uuid, e.name AS entity, e.kind AS entity_kind, f.predicate, f.value,
                f.confidence, f.support_count AS support, f.status, f.last_seen
         FROM facts f JOIN entities e ON e.id = f.entity_id
         ${whereSql}
         ORDER BY f.confidence DESC, f.support_count DESC, f.last_seen DESC
         LIMIT ?`,
      )
      .all(...params, limit);
    return writeJson(res, 200, { count: rows.length, rows });
  }

  const factMatch = /^\/api\/facts\/([0-9a-f-]+)$/i.exec(url.pathname);
  if (method === 'GET' && factMatch !== null) {
    const uuid = factMatch[1] as string;
    const handle = memory.fact(uuid as unknown as never);
    if (handle === undefined) {
      return writeJson(res, 404, { error: 'not_found', message: `fact ${uuid} not found` });
    }
    return writeJson(res, 200, {
      fact: handle.row,
      entity: handle.entity(),
      provenance: handle.provenance(),
      history: handle.history(),
    });
  }

  if (method === 'GET' && url.pathname === '/api/contradictions') {
    const unresolvedOnly = url.searchParams.get('unresolved_only') === '1';
    const limit = clampInt(url.searchParams.get('limit'), 100, 1, 1000);
    const rows = memory.contradictions({ unresolvedOnly, limit });
    // Resolve fact UUIDs from internal ids for display convenience.
    const raw = memory.unsafeRawDatabase();
    const enriched = rows.map((r) => {
      const a = raw
        .prepare('SELECT uuid FROM facts WHERE id = ?')
        .get<{ uuid: string }>(r.fact_a_id);
      const b = raw
        .prepare('SELECT uuid FROM facts WHERE id = ?')
        .get<{ uuid: string }>(r.fact_b_id);
      return { ...r, fact_a_uuid: a?.uuid ?? null, fact_b_uuid: b?.uuid ?? null };
    });
    return writeJson(res, 200, { count: rows.length, rows: enriched });
  }

  if (method === 'GET' && url.pathname === '/api/audit') {
    const agent = url.searchParams.get('agent');
    const operation = url.searchParams.get('operation');
    const limit = clampInt(url.searchParams.get('limit'), 200, 1, 2000);

    const raw = memory.unsafeRawDatabase();
    const where: string[] = [];
    const params: unknown[] = [];
    if (agent !== null && agent !== '') {
      where.push('p.agent = ?');
      params.push(agent);
    }
    if (operation !== null && operation !== '') {
      where.push('p.operation = ?');
      params.push(operation);
    }
    const whereSql = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`;

    const rows = raw
      .prepare(
        `SELECT
           p.id, p.created_at, p.operation, p.agent, p.notes,
           f.uuid AS fact_uuid, f.predicate, f.value,
           e.name AS entity, e.kind AS entity_kind,
           p.episode_id
         FROM provenance p
         LEFT JOIN facts f ON f.id = p.fact_id
         LEFT JOIN entities e ON e.id = f.entity_id
         ${whereSql}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT ?`,
      )
      .all(...params, limit);
    return writeJson(res, 200, { count: rows.length, rows });
  }

  if (method === 'POST' && url.pathname === '/api/sql') {
    const body = await readBody(req);
    let payload: { sql?: unknown; params?: unknown };
    try {
      payload = JSON.parse(body) as { sql?: unknown; params?: unknown };
    } catch {
      return writeJson(res, 400, { error: 'bad_json' });
    }
    if (typeof payload.sql !== 'string' || payload.sql.length === 0) {
      return writeJson(res, 400, { error: 'sql_required' });
    }
    const trimmed = payload.sql.trimStart().toUpperCase();
    if (
      !trimmed.startsWith('SELECT') &&
      !trimmed.startsWith('WITH ') &&
      !trimmed.startsWith('PRAGMA')
    ) {
      return writeJson(res, 403, {
        error: 'read_only',
        message: 'inspector accepts only SELECT / WITH / PRAGMA in v0 (read-only by default)',
      });
    }
    const params = Array.isArray(payload.params) ? payload.params : [];
    try {
      const rows = memory
        .unsafeRawDatabase()
        .prepare(payload.sql)
        .all(...params);
      // Strip BLOBs (embeddings) from arbitrary SQL output too.
      const cleaned = rows.map((row) => stripBlobs(row));
      return writeJson(res, 200, { count: rows.length, rows: cleaned });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return writeJson(res, 400, { error: 'sql_error', message: msg });
    }
  }

  writeJson(res, 404, { error: 'not_found', path: url.pathname });
}

// ─── Static-asset resolution ──────────────────────────────────────────────

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Locate a bundled inspector asset. We look in two places to support both the
 * dev workflow (running from source) and the published binary (assets co-located
 * with the JS bundle):
 *
 *   1. ./inspector-assets/<file>            (sibling of compiled dist/index.js)
 *   2. ../../inspector/dist/<file>          (monorepo dev — read straight from
 *                                            packages/inspector/dist/)
 */
function loadAsset(file: string): { bytes: Buffer; path: string } {
  const candidates = [
    pathResolve(HERE, 'inspector-assets', file),
    pathResolve(HERE, '..', '..', 'inspector', 'dist', file),
  ];
  for (const p of candidates) {
    try {
      return { bytes: readFileSync(p), path: p };
    } catch {
      // try next
    }
  }
  throw new Error(
    `inspector asset not found: ${file}\n  Looked in:\n    ${candidates.join('\n    ')}`,
  );
}

function serveStatic(res: ServerResponse, file: string, mime: string): void {
  try {
    const { bytes } = loadAsset(file);
    res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-cache' });
    res.end(bytes);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    writeJson(res, 500, { error: 'asset_missing', message: msg });
  }
}

// ─── helpers ──────────────────────────────────────────────────────────────

function writeJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(`${JSON.stringify(body, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))}\n`);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveP, rejectP) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolveP(Buffer.concat(chunks).toString('utf8')));
    req.on('error', rejectP);
  });
}

function clampInt(raw: string | null, dflt: number, min: number, max: number): number {
  if (raw === null) return dflt;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(min, Math.min(max, n));
}

function stripBlobs(row: unknown): unknown {
  if (row === null || typeof row !== 'object') return row;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
    if (v instanceof Uint8Array) {
      out[k] = { __type: 'Uint8Array', byteLength: v.byteLength };
    } else {
      out[k] = v;
    }
  }
  return out;
}

// Silences "unused" warning when the file is consumed only via the bundle.
void join;

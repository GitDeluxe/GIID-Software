/**
 * `mnemo facts <path>` — list facts, optionally filtered by entity / predicate / status.
 */

import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, emitJsonl, header, openMnemo, truncate } from '../helpers.js';

interface FactsOptions {
  entity?: string;
  predicate?: string;
  status: 'active' | 'contradicted' | 'retired' | 'forgotten' | '*';
  limit: string;
  embeddings: 'ollama' | 'mock';
  json?: boolean;
  jsonl?: boolean;
}

export function registerFacts(program: Command): void {
  program
    .command('facts')
    .description('List facts in the file, optionally filtered by entity/predicate/status')
    .argument('<path>', '.mnemo file')
    .option('--entity <name>', 'restrict to a given entity name')
    .option('--predicate <p>', 'restrict to a given predicate')
    .option(
      '--status <status>',
      "fact status: active | retired | forgotten | contradicted | '*'",
      'active',
    )
    .option('--limit <n>', 'maximum rows', '100')
    .option(
      '--embeddings <provider>',
      'embeddings provider (defaults to mock — no network needed for facts)',
      'mock',
    )
    .option('--json', 'emit a single JSON document', false)
    .option('--jsonl', 'emit one JSON line per row', false)
    .action(async (path: string, opts: FactsOptions) => {
      const limit = Number.parseInt(opts.limit, 10);
      if (!Number.isFinite(limit) || limit <= 0) throw new Error('--limit must be > 0');

      const memory = await openMnemo(path, { embeddings: opts.embeddings });
      try {
        // Use raw SQL via the engine to keep the CLI light (avoid having to
        // resolve every entity to an EntityHandle just to list facts).
        const raw = memory.unsafeRawDatabase();
        const where: string[] = [];
        const params: unknown[] = [];

        if (opts.status !== '*') {
          where.push('f.status = ?');
          params.push(opts.status);
        }
        if (opts.predicate !== undefined) {
          where.push('f.predicate = ?');
          params.push(opts.predicate);
        }
        if (opts.entity !== undefined) {
          where.push('e.name = ?');
          params.push(opts.entity);
        }
        const whereSql = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`;

        const sql = `
          SELECT
            f.uuid          AS uuid,
            e.name          AS entity,
            e.kind          AS entity_kind,
            f.predicate     AS predicate,
            f.value         AS value,
            f.confidence    AS confidence,
            f.support_count AS support,
            f.status        AS status,
            f.last_seen     AS last_seen
          FROM facts f
          JOIN entities e ON e.id = f.entity_id
          ${whereSql}
          ORDER BY f.confidence DESC, f.support_count DESC, f.last_seen DESC
          LIMIT ?`;

        interface Row {
          uuid: string;
          entity: string;
          entity_kind: string;
          predicate: string;
          value: string;
          confidence: number;
          support: number;
          status: string;
          last_seen: string;
        }
        const rows = raw.prepare(sql).all<Row>(...params, limit);

        if (opts.jsonl) {
          emitJsonl(rows);
          return;
        }
        if (opts.json) {
          emitJson({ count: rows.length, rows });
          return;
        }

        process.stdout.write(
          `\n${header(`mnemo facts — ${rows.length} row${rows.length === 1 ? '' : 's'}`)}\n\n`,
        );
        if (rows.length === 0) {
          process.stdout.write(kleur.dim('  (no facts)\n\n'));
          return;
        }
        for (const r of rows) {
          const conf = `${(r.confidence * 100).toFixed(0)}%`.padStart(4, ' ');
          process.stdout.write(
            `  ${kleur.dim(r.uuid.slice(0, 8))}  ${kleur.green(conf)}  ${kleur.cyan(r.entity)}  ${kleur.magenta(r.predicate)} = ${truncate(r.value, 50)}  ${kleur.dim(`(×${r.support}, ${r.status})`)}\n`,
          );
        }
        process.stdout.write('\n');
      } finally {
        await memory.close();
      }
    });
}

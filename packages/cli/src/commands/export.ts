/**
 * `mnemo export <path>` — dump the contents of a .mnemo file to JSON/JSONL.
 *
 * Embeddings are emitted as base64-encoded `Uint8Array` markers (see helpers.ts)
 * so a JSONL round-trip preserves the bytes.
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, emitJsonl, openMnemo } from '../helpers.js';

interface ExportOptions {
  format: 'json' | 'jsonl';
  out?: string;
  embeddings: 'ollama' | 'mock';
  tables?: string;
}

const KNOWN_TABLES = ['entities', 'episodes', 'facts', 'provenance', 'contradictions'] as const;

export function registerExport(program: Command): void {
  program
    .command('export')
    .description('Dump entities/episodes/facts/provenance/contradictions to JSON or JSONL')
    .argument('<path>', '.mnemo file')
    .option('--format <fmt>', 'output format: json | jsonl', 'json')
    .option('--out <file>', 'write to a file instead of stdout')
    .option('--tables <list>', 'comma-separated subset of tables to export (default: all)')
    .option(
      '--embeddings <provider>',
      'embeddings provider (mock is fine — export reads only)',
      'mock',
    )
    .action(async (path: string, opts: ExportOptions) => {
      if (opts.format !== 'json' && opts.format !== 'jsonl') {
        throw new Error("--format must be 'json' or 'jsonl'");
      }

      const wanted =
        opts.tables === undefined
          ? KNOWN_TABLES
          : opts.tables
              .split(',')
              .map((s) => s.trim())
              .filter((s) => s.length > 0);
      for (const t of wanted) {
        if (!(KNOWN_TABLES as readonly string[]).includes(t)) {
          throw new Error(`unknown table: ${t} (allowed: ${KNOWN_TABLES.join(', ')})`);
        }
      }

      const memory = await openMnemo(path, { embeddings: opts.embeddings });
      try {
        const raw = memory.unsafeRawDatabase();
        const dump: Record<string, unknown[]> = {};
        for (const table of wanted) {
          dump[table] = raw.prepare(`SELECT * FROM ${table}`).all();
        }
        dump.meta = [memory.describe()] as unknown[];

        if (opts.out !== undefined) {
          const target = resolve(opts.out);
          if (opts.format === 'jsonl') {
            // JSONL: one line per row, prefixed with the table name.
            const lines: string[] = [];
            for (const [table, rows] of Object.entries(dump)) {
              for (const row of rows) {
                lines.push(JSON.stringify({ __table: table, ...(row as object) }));
              }
            }
            writeFileSync(target, `${lines.join('\n')}\n`);
          } else {
            writeFileSync(target, `${JSON.stringify(dump, null, 2)}\n`);
          }
          const totalRows = Object.values(dump).reduce((n, rows) => n + rows.length, 0);
          process.stdout.write(
            `${kleur.green('✓')} exported ${totalRows} rows across ${wanted.length} table(s) to ${kleur.cyan(target)}\n`,
          );
          return;
        }

        // Stream to stdout.
        if (opts.format === 'jsonl') {
          const allRows: unknown[] = [];
          for (const [table, rows] of Object.entries(dump)) {
            for (const row of rows) {
              allRows.push({ __table: table, ...(row as object) });
            }
          }
          emitJsonl(allRows);
        } else {
          emitJson(dump);
        }
      } finally {
        await memory.close();
      }
    });
}

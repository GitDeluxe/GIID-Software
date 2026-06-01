/**
 * `mnemo stats <path>` — print rich statistics about a .mnemo file.
 */

import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, header, openMnemo } from '../helpers.js';

interface StatsOptions {
  embeddings: 'ollama' | 'mock';
  topEntities: string;
  json?: boolean;
}

export function registerStats(program: Command): void {
  program
    .command('stats')
    .description('Print rich statistics about a .mnemo file')
    .argument('<path>', '.mnemo file')
    .option('--top-entities <n>', 'how many top entities to show', '5')
    .option('--embeddings <provider>', 'embeddings provider (mock is fine, read-only)', 'mock')
    .option('--json', 'emit JSON instead of pretty output', false)
    .action(async (path: string, opts: StatsOptions) => {
      const topN = Number.parseInt(opts.topEntities, 10);
      if (!Number.isFinite(topN) || topN < 0) throw new Error('--top-entities must be ≥ 0');

      const target = resolve(path);
      const fileSize = statSync(target).size;

      const memory = await openMnemo(path, { embeddings: opts.embeddings });
      try {
        const raw = memory.unsafeRawDatabase();
        const meta = memory.describe();

        const count = (table: string): number =>
          raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get<{ n: number }>()?.n ?? 0;

        const counts = {
          entities: count('entities'),
          episodes: count('episodes'),
          facts: count('facts'),
          provenance: count('provenance'),
          contradictions: count('contradictions'),
        };

        const factsByStatus = raw
          .prepare('SELECT status, COUNT(*) AS n FROM facts GROUP BY status ORDER BY n DESC')
          .all<{ status: string; n: number }>();

        const episodesWithEmbedding =
          raw
            .prepare('SELECT COUNT(*) AS n FROM episodes WHERE embedding IS NOT NULL')
            .get<{ n: number }>()?.n ?? 0;

        const factsWithEmbedding =
          raw
            .prepare('SELECT COUNT(*) AS n FROM facts WHERE value_embedding IS NOT NULL')
            .get<{ n: number }>()?.n ?? 0;

        const agents = raw
          .prepare(
            'SELECT agent, COUNT(*) AS n FROM episodes GROUP BY agent ORDER BY n DESC LIMIT 10',
          )
          .all<{ agent: string; n: number }>();

        const topEntities = raw
          .prepare(`
            SELECT e.name AS name, e.kind AS kind, COUNT(f.id) AS facts
            FROM entities e
            LEFT JOIN facts f ON f.entity_id = e.id AND f.status = 'active'
            GROUP BY e.id
            ORDER BY facts DESC, e.name ASC
            LIMIT ?
          `)
          .all<{ name: string; kind: string; facts: number }>(topN);

        const dateRange = raw
          .prepare('SELECT MIN(occurred_at) AS first, MAX(occurred_at) AS last FROM episodes')
          .get<{ first: string | null; last: string | null }>();

        const stats = {
          file: target,
          fileSizeBytes: fileSize,
          meta,
          counts,
          factsByStatus,
          embeddingsCoverage: {
            episodes: counts.episodes === 0 ? null : episodesWithEmbedding / counts.episodes,
            facts: counts.facts === 0 ? null : factsWithEmbedding / counts.facts,
          },
          dateRange,
          agents,
          topEntities,
        };

        if (opts.json) {
          emitJson(stats);
          return;
        }

        process.stdout.write(`\n${header(`mnemo stats — ${target}`)}\n`);
        process.stdout.write(`  ${kleur.cyan('file size')}        ${formatBytes(fileSize)}\n`);
        process.stdout.write(`  ${kleur.cyan('schema version')}   ${meta.schemaVersion}\n`);
        process.stdout.write(
          `  ${kleur.cyan('embedding model')}  ${meta.embeddingModel} (dim=${meta.embeddingDim})\n`,
        );
        process.stdout.write(`  ${kleur.cyan('lain_family')}      ${meta.lainFamily}\n`);

        process.stdout.write(`\n  ${kleur.bold('Counts')}\n`);
        for (const [k, n] of Object.entries(counts)) {
          process.stdout.write(`    ${k.padEnd(15, ' ')} ${kleur.green(String(n))}\n`);
        }

        process.stdout.write(`\n  ${kleur.bold('Facts by status')}\n`);
        if (factsByStatus.length === 0) {
          process.stdout.write(kleur.dim('    (no facts)\n'));
        } else {
          for (const s of factsByStatus) {
            process.stdout.write(`    ${s.status.padEnd(15, ' ')} ${kleur.green(String(s.n))}\n`);
          }
        }

        process.stdout.write(`\n  ${kleur.bold('Embedding coverage')}\n`);
        process.stdout.write(
          `    episodes        ${formatCoverage(stats.embeddingsCoverage.episodes)}\n`,
        );
        process.stdout.write(
          `    facts           ${formatCoverage(stats.embeddingsCoverage.facts)}\n`,
        );

        if (dateRange?.first !== null && dateRange?.first !== undefined) {
          process.stdout.write(`\n  ${kleur.bold('Date range')}\n`);
          process.stdout.write(`    first episode   ${dateRange?.first}\n`);
          process.stdout.write(`    last episode    ${dateRange?.last}\n`);
        }

        if (agents.length > 0) {
          process.stdout.write(`\n  ${kleur.bold('Top agents')}\n`);
          for (const a of agents) {
            process.stdout.write(`    ${a.agent.padEnd(20, ' ')} ${kleur.green(String(a.n))}\n`);
          }
        }

        if (topEntities.length > 0) {
          process.stdout.write(`\n  ${kleur.bold(`Top ${topN} entities`)}\n`);
          for (const e of topEntities) {
            process.stdout.write(
              `    ${e.name.padEnd(20, ' ')} ${kleur.dim(`(${e.kind})`)}  ${kleur.green(`${e.facts} fact${e.facts === 1 ? '' : 's'}`)}\n`,
            );
          }
        }

        process.stdout.write('\n');
      } finally {
        await memory.close();
      }
    });
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatCoverage(v: number | null): string {
  if (v === null) return kleur.dim('n/a');
  const pct = (v * 100).toFixed(1);
  return v < 0.5 ? kleur.yellow(`${pct}%`) : kleur.green(`${pct}%`);
}

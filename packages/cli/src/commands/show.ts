/**
 * `mnemo show <path>` — print a one-screen summary of a .mnemo file.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFile } from '@giid/lain-mnemo';
import type { Command } from 'commander';
import kleur from 'kleur';

export function registerShow(program: Command): void {
  program
    .command('show')
    .description('Print a summary of a .mnemo file (entities, episodes, facts, meta)')
    .argument('<path>', 'path to the .mnemo file')
    .option('--json', 'emit JSON instead of human-readable output', false)
    .action(async (path: string, opts: { json: boolean }) => {
      const target = resolve(path);
      if (!existsSync(target)) {
        process.stderr.write(
          `${kleur.red('mnemo:')} file not found: ${target}\n  Run '${kleur.cyan(`mnemo init ${path}`)}' to create it first.\n`,
        );
        process.exit(1);
      }
      const db = await openFile(target);
      const meta = db.meta();

      const counts = {
        entities: countOf(db, 'entities'),
        episodes: countOf(db, 'episodes'),
        facts: countOf(db, 'facts'),
        provenance: countOf(db, 'provenance'),
        contradictions: countOf(db, 'contradictions'),
      };

      db.close();

      if (opts.json) {
        process.stdout.write(`${JSON.stringify({ meta, counts }, null, 2)}\n`);
        return;
      }

      process.stdout.write(
        [
          kleur.bold(`Mnemo — ${target}`),
          '',
          `  ${kleur.cyan('meta')}`,
          `    schema_version   ${meta.schemaVersion}`,
          `    lain_family      ${meta.lainFamily}`,
          `    embedding_model  ${meta.embeddingModel}`,
          `    embedding_dim    ${meta.embeddingDim}`,
          `    created_at       ${meta.createdAt}`,
          `    mnemo_version    ${meta.mnemoVersion}`,
          '',
          `  ${kleur.cyan('counts')}`,
          `    entities         ${counts.entities}`,
          `    episodes         ${counts.episodes}`,
          `    facts            ${counts.facts}`,
          `    provenance       ${counts.provenance}`,
          `    contradictions   ${counts.contradictions}`,
          '',
        ].join('\n'),
      );
    });
}

function countOf(
  db: Awaited<ReturnType<typeof openFile>>,
  table: 'entities' | 'episodes' | 'facts' | 'provenance' | 'contradictions',
): number {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get<{ n: number }>();
  return row?.n ?? 0;
}

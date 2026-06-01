/**
 * `mnemo audit <path> <fact-uuid>` — render the full provenance chain of a fact.
 */

import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, header, openMnemo } from '../helpers.js';

interface AuditOptions {
  embeddings: 'ollama' | 'mock';
  json?: boolean;
}

export function registerAudit(program: Command): void {
  program
    .command('audit')
    .description('Show the full provenance chain (who did what when) of a fact')
    .argument('<path>', '.mnemo file')
    .argument('<fact-uuid>', 'UUID of the fact')
    .option(
      '--embeddings <provider>',
      'embeddings provider (mock is fine, no embedding needed)',
      'mock',
    )
    .option('--json', 'emit JSON instead of pretty output', false)
    .action(async (path: string, factUuid: string, opts: AuditOptions) => {
      const memory = await openMnemo(path, { embeddings: opts.embeddings });
      try {
        // FactUuid is a brand type — at runtime it's a string.
        const handle = memory.fact(factUuid as unknown as never);
        if (handle === undefined) {
          throw new Error(`fact not found: ${factUuid}`);
        }

        const entity = handle.entity();
        const provenance = handle.provenance();

        if (opts.json) {
          emitJson({
            fact: handle.row,
            entity,
            provenance,
          });
          return;
        }

        process.stdout.write(`\n${header(`mnemo audit — ${handle.row.uuid}`)}\n\n`);
        process.stdout.write(
          `  ${kleur.cyan('entity')}      ${entity?.name ?? '?'} (${entity?.kind ?? '?'})\n`,
        );
        process.stdout.write(`  ${kleur.cyan('predicate')}   ${handle.row.predicate}\n`);
        process.stdout.write(`  ${kleur.cyan('value')}       ${handle.row.value}\n`);
        process.stdout.write(
          `  ${kleur.cyan('confidence')}  ${(handle.row.confidence * 100).toFixed(1)}%\n`,
        );
        process.stdout.write(`  ${kleur.cyan('support')}     ×${handle.row.support_count}\n`);
        process.stdout.write(`  ${kleur.cyan('status')}      ${handle.row.status}\n`);
        process.stdout.write(`  ${kleur.cyan('first_seen')}  ${handle.row.first_seen}\n`);
        process.stdout.write(`  ${kleur.cyan('last_seen')}   ${handle.row.last_seen}\n`);
        process.stdout.write(`\n  ${kleur.bold('Provenance chain (oldest first):')}\n`);
        if (provenance.length === 0) {
          process.stdout.write(
            kleur.dim('    (none — should never happen, please file an issue)\n'),
          );
        } else {
          for (const p of provenance) {
            const op = p.operation.padEnd(10, ' ');
            const ep = p.episode_id !== null ? kleur.dim(` ←episode#${p.episode_id}`) : '';
            const notes = p.notes !== null && p.notes !== '' ? kleur.dim(`   "${p.notes}"`) : '';
            process.stdout.write(
              `    ${kleur.dim(p.created_at)}  ${kleur.green(op)}  ${kleur.cyan(p.agent)}${ep}${notes}\n`,
            );
          }
        }
        process.stdout.write('\n');
      } finally {
        await memory.close();
      }
    });
}

/**
 * `mnemo contradict <path> <factA> <factB> --resolution <r>` — record an
 * explicit contradiction between two facts.
 */

import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, header, openMnemo } from '../helpers.js';

interface ContradictOptions {
  resolution: 'a_wins' | 'b_wins' | 'both_valid' | 'unresolved';
  notes?: string;
  embeddings: 'ollama' | 'mock';
  agent?: string;
  json?: boolean;
}

export function registerContradict(program: Command): void {
  program
    .command('contradict')
    .description('Record an explicit contradiction between two facts')
    .argument('<path>', '.mnemo file')
    .argument('<factA>', 'UUID of the first fact')
    .argument('<factB>', 'UUID of the second fact')
    .option(
      '--resolution <r>',
      'how the contradiction is resolved: a_wins | b_wins | both_valid | unresolved',
      'unresolved',
    )
    .option('--notes <text>', 'free-form notes attached to the provenance row')
    .option('--agent <name>', 'identifier of the resolving agent', 'mnemo-cli')
    .option(
      '--embeddings <provider>',
      'embeddings provider (mock is fine, no embedding needed)',
      'mock',
    )
    .option('--json', 'emit JSON instead of pretty output', false)
    .action(async (path: string, factA: string, factB: string, opts: ContradictOptions) => {
      const allowed = ['a_wins', 'b_wins', 'both_valid', 'unresolved'] as const;
      if (!(allowed as readonly string[]).includes(opts.resolution)) {
        throw new Error(`--resolution must be one of ${allowed.join(' | ')}`);
      }

      const memory = await openMnemo(path, {
        embeddings: opts.embeddings,
        ...(opts.agent !== undefined ? { agent: opts.agent } : {}),
      });
      try {
        const id = memory.contradict(factA as unknown as never, factB as unknown as never, {
          resolution: opts.resolution,
          ...(opts.notes !== undefined ? { notes: opts.notes } : {}),
        });

        const factAState = memory.fact(factA as unknown as never)?.row.status;
        const factBState = memory.fact(factB as unknown as never)?.row.status;

        if (opts.json) {
          emitJson({ id, resolution: opts.resolution, factA: factAState, factB: factBState });
          return;
        }

        process.stdout.write(`\n${header('mnemo contradict')}\n`);
        process.stdout.write(`  ${kleur.cyan('id')}          ${id}\n`);
        process.stdout.write(`  ${kleur.cyan('resolution')}  ${opts.resolution}\n`);
        process.stdout.write(
          `  ${kleur.cyan('factA')}       ${factA}  → ${kleur.green(factAState ?? '?')}\n`,
        );
        process.stdout.write(
          `  ${kleur.cyan('factB')}       ${factB}  → ${kleur.green(factBState ?? '?')}\n`,
        );
        if (opts.notes !== undefined) {
          process.stdout.write(`  ${kleur.cyan('notes')}       "${opts.notes}"\n`);
        }
        process.stdout.write('\n');
      } finally {
        await memory.close();
      }
    });
}

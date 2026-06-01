/**
 * `mnemo migrate <path>` — apply pending schema migrations.
 *
 * In v0.x there are no migration files; this command exists so the contract
 * is in place. Once `packages/core/src/migrations/NNNN-*.sql` files start
 * landing, this command will:
 *
 *  1. read the file's `mnemo_meta.schema_version`;
 *  2. resolve the list of migrations strictly greater than that version, up to
 *     the requested target (or the SDK's compile-time `SCHEMA_VERSION`);
 *  3. apply each one inside its own transaction;
 *  4. bump `mnemo_meta.schema_version` and `mnemo_version`.
 *
 * Today: reports the file's current version and the SDK's version, and exits
 * 0 (no-op) when they match, 1 with an actionable message otherwise.
 */

import { SCHEMA_VERSION } from '@giid/lain-mnemo';
import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, header, openMnemo } from '../helpers.js';

interface MigrateOptions {
  to?: string;
  dryRun?: boolean;
  embeddings: 'ollama' | 'mock';
  json?: boolean;
}

export function registerMigrate(program: Command): void {
  program
    .command('migrate')
    .description('Apply pending schema migrations (v0: no-op, contract is in place)')
    .argument('<path>', '.mnemo file')
    .option('--to <version>', 'target schema version (default: SDK current)')
    .option('--dry-run', 'show what would happen without writing', false)
    .option('--embeddings <provider>', 'embeddings provider (mock is fine)', 'mock')
    .option('--json', 'emit JSON instead of pretty output', false)
    .action(async (path: string, opts: MigrateOptions) => {
      const target = opts.to ?? SCHEMA_VERSION;
      const memory = await openMnemo(path, { embeddings: opts.embeddings });
      try {
        const meta = memory.describe();
        const file = meta.schemaVersion;

        const report = {
          file,
          sdk: SCHEMA_VERSION,
          target,
          pending: [] as string[],
          applied: [] as string[],
          dryRun: opts.dryRun === true,
          message:
            file === target
              ? 'already at target schema version — nothing to do'
              : `would migrate from ${file} → ${target}, but no migration files ship in v${SCHEMA_VERSION} yet`,
        };

        if (opts.json) {
          emitJson(report);
          process.exit(file === target ? 0 : 1);
        }

        process.stdout.write(`\n${header('mnemo migrate')}\n`);
        process.stdout.write(`  ${kleur.cyan('file')}     ${file}\n`);
        process.stdout.write(`  ${kleur.cyan('sdk')}      ${SCHEMA_VERSION}\n`);
        process.stdout.write(`  ${kleur.cyan('target')}   ${target}\n`);
        if (file === target) {
          process.stdout.write(`\n${kleur.green('✓')} ${report.message}\n\n`);
          return;
        }
        process.stdout.write(`\n${kleur.yellow('!')} ${report.message}\n\n`);
        process.exit(1);
      } finally {
        await memory.close();
      }
    });
}

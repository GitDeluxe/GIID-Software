/**
 * `mnemo init <path>` — bootstrap a fresh `.mnemo` file.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFile } from '@giid/lain-mnemo';
import type { Command } from 'commander';
import kleur from 'kleur';

interface InitOptions {
  agent: string;
  embeddings: 'ollama' | 'openai' | 'mock';
  model?: string;
  dim?: string;
  force?: boolean;
}

export function registerInit(program: Command): void {
  program
    .command('init')
    .description('Create a new .mnemo file with the canonical schema')
    .argument('<path>', 'where to create the file (e.g. ./greg.mnemo)')
    .option('--agent <name>', 'agent identifier written to mnemo_meta', 'mnemo-cli')
    .option('--embeddings <provider>', 'embeddings provider: ollama | openai | mock', 'ollama')
    .option('--model <model>', 'embedding model name')
    .option('--dim <n>', 'embedding vector dimension')
    .option('--force', 'overwrite if the file already exists', false)
    .action(async (path: string, opts: InitOptions) => {
      const target = resolve(path);
      if (existsSync(target) && !opts.force) {
        throw new Error(`${target} already exists. Re-run with --force to overwrite.`);
      }

      const dim = opts.dim !== undefined ? Number.parseInt(opts.dim, 10) : undefined;
      if (dim !== undefined && (!Number.isFinite(dim) || dim <= 0)) {
        throw new Error(`--dim must be a positive integer (got ${opts.dim})`);
      }

      const db = await openFile(target, {
        embeddingModel: opts.model,
        embeddingDim: dim,
      });
      const meta = db.meta();
      db.close();

      process.stdout.write(
        [
          `${kleur.green('✓')} created ${kleur.cyan(target)}`,
          `  agent           ${opts.agent}`,
          `  embeddings      ${opts.embeddings}`,
          `  embedding_model ${meta.embeddingModel}`,
          `  embedding_dim   ${meta.embeddingDim}`,
          `  schema_version  ${meta.schemaVersion}`,
          `  lain_family     ${meta.lainFamily}`,
          '',
          `Next: ${kleur.dim(`mnemo show ${path}`)}`,
          '',
        ].join('\n'),
      );
    });
}

/**
 * `mnemo recall <path> <query>` — semantic search across the file.
 */

import type { Command } from 'commander';
import kleur from 'kleur';
import { emitJson, emitJsonl, formatSimilarity, header, openMnemo, truncate } from '../helpers.js';

interface RecallOptions {
  limit: string;
  threshold: string;
  target: 'episodes' | 'facts';
  agent?: string;
  actor?: string;
  entity?: string;
  status?: string;
  embeddings: 'ollama' | 'mock';
  model?: string;
  ollamaUrl?: string;
  json?: boolean;
  jsonl?: boolean;
}

export function registerRecall(program: Command): void {
  program
    .command('recall')
    .description('Semantic search — find episodes (or facts) similar to a query')
    .argument('<path>', '.mnemo file')
    .argument('<query>', 'natural-language query')
    .option('--limit <n>', 'maximum results', '10')
    .option('--threshold <x>', 'minimum cosine similarity', '0')
    .option('--target <kind>', 'search target: episodes | facts', 'episodes')
    .option('--actor <name>', 'restrict to a given actor')
    .option('--agent <name>', 'restrict to episodes written by this agent')
    .option('--entity <name>', 'restrict to a given entity (facts only)')
    .option('--status <status>', 'fact status filter (facts only)', 'active')
    .option('--embeddings <provider>', 'embeddings provider: ollama | mock', 'ollama')
    .option('--model <name>', 'embedding model (forwarded to the adapter)')
    .option('--ollama-url <url>', 'override the Ollama base URL')
    .option('--json', 'emit a single JSON document instead of pretty output', false)
    .option('--jsonl', 'emit one JSON line per result', false)
    .action(async (path: string, query: string, opts: RecallOptions) => {
      const limit = Number.parseInt(opts.limit, 10);
      const threshold = Number.parseFloat(opts.threshold);
      if (!Number.isFinite(limit) || limit <= 0) throw new Error('--limit must be > 0');
      if (!Number.isFinite(threshold) || threshold < -1 || threshold > 1) {
        throw new Error('--threshold must be in [-1, 1]');
      }

      const memory = await openMnemo(path, {
        embeddings: opts.embeddings,
        model: opts.model,
        ollamaUrl: opts.ollamaUrl,
      });
      try {
        const results = await memory.recall(query, {
          limit,
          threshold,
          target: opts.target,
          filter: {
            ...(opts.actor !== undefined ? { actor: opts.actor } : {}),
            ...(opts.agent !== undefined ? { agent: opts.agent } : {}),
            ...(opts.entity !== undefined ? { entity: opts.entity } : {}),
            ...(opts.status !== undefined
              ? { status: opts.status as 'active' | 'contradicted' | 'retired' | 'forgotten' }
              : {}),
          },
        });

        if (opts.jsonl) {
          emitJsonl(results);
          return;
        }
        if (opts.json) {
          emitJson({ query, target: opts.target, count: results.length, results });
          return;
        }

        process.stdout.write(
          `\n${header(`mnemo recall — "${query}"`)} (${results.length} hit${results.length === 1 ? '' : 's'})\n\n`,
        );
        if (results.length === 0) {
          process.stdout.write(kleur.dim('  (no matches)\n\n'));
          return;
        }
        for (const r of results) {
          if (r.kind === 'episode') {
            const e = r.episode;
            process.stdout.write(
              `  ${kleur.green(formatSimilarity(r.similarity))}  ${kleur.dim(e.uuid.slice(0, 8))}  ${kleur.cyan(e.actor ?? '·')}  ${truncate(e.content, 70)}\n`,
            );
          } else {
            const f = r.fact;
            process.stdout.write(
              `  ${kleur.green(formatSimilarity(r.similarity))}  ${kleur.dim(f.uuid.slice(0, 8))}  ${kleur.magenta(f.predicate)}=${truncate(f.value, 50)}\n`,
            );
          }
        }
        process.stdout.write('\n');
      } finally {
        await memory.close();
      }
    });
}

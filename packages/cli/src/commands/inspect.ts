/**
 * `mnemo inspect <path>` — launch the local web Inspector.
 *
 * Spawns an HTTP server (read-only by default), opens the SPA in the user's
 * browser when possible, and keeps running until Ctrl+C.
 */

import { spawn } from 'node:child_process';
import type { Command } from 'commander';
import kleur from 'kleur';
import { openMnemo } from '../helpers.js';
import { startInspectorServer } from '../inspector-server.js';

interface InspectOptions {
  port: string;
  host: string;
  embeddings: 'ollama' | 'mock';
  open: boolean;
}

export function registerInspect(program: Command): void {
  program
    .command('inspect')
    .description('Launch the local web Inspector (read-only) on http://localhost:7777')
    .argument('<path>', '.mnemo file')
    .option('--port <n>', 'HTTP port', '7777')
    .option('--host <h>', 'bind host', '127.0.0.1')
    .option(
      '--embeddings <provider>',
      'embeddings provider (mock is fine — inspector is read-only)',
      'mock',
    )
    .option('--no-open', "don't try to open the browser automatically")
    .action(async (path: string, opts: InspectOptions) => {
      const port = Number.parseInt(opts.port, 10);
      if (!Number.isFinite(port) || port <= 0 || port > 65_535) {
        throw new Error('--port must be a valid TCP port');
      }

      const memory = await openMnemo(path, { embeddings: opts.embeddings });
      const handle = await startInspectorServer({ memory, port, host: opts.host });

      const url = handle.url;
      process.stdout.write(
        [
          '',
          `${kleur.bold().cyan('Mnemo Inspector')} — ${kleur.dim('read-only')}`,
          `  URL    ${kleur.green(url)}`,
          `  file   ${kleur.dim(path)}`,
          `  Press ${kleur.bold('Ctrl+C')} to stop.`,
          '',
        ].join('\n'),
      );

      if (opts.open !== false) {
        openBrowser(url);
      }

      // Wait for SIGINT / SIGTERM to gracefully shut down.
      const stop = async (): Promise<void> => {
        process.stdout.write(`\n${kleur.dim('shutting down...')}\n`);
        await handle.close();
        await memory.close();
        process.exit(0);
      };
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);

      // Keep the event loop alive.
      await new Promise<void>(() => {
        /* never resolves; SIGINT does the exit. */
      });
    });
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  try {
    spawn(cmd[0] as string, cmd[1] as string[], { stdio: 'ignore', detached: true }).unref();
  } catch {
    // Best-effort; user can copy/paste the URL.
  }
}

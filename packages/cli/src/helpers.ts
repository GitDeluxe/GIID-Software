/**
 * Shared helpers for CLI commands.
 *
 * @packageDocumentation
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Mnemo } from '@giid/lain-mnemo-client';
import { MockAdapter } from '@giid/lain-mnemo-embeddings/mock';
import { OllamaAdapter } from '@giid/lain-mnemo-embeddings/ollama';
import kleur from 'kleur';

/** Shared CLI-level flags for any command that opens a `.mnemo` file. */
export interface OpenFlags {
  /** Provider for query embeddings. Default: `ollama`. */
  embeddings?: 'ollama' | 'mock';
  /** Model name. Forwarded to the adapter. */
  model?: string;
  /** Override the Ollama base URL. */
  ollamaUrl?: string;
  /** Agent identifier written to provenance. */
  agent?: string;
}

/**
 * Open a `.mnemo` file with a sensibly-defaulted embeddings adapter.
 *
 * - `--embeddings mock` works fully offline (deterministic, no network).
 * - `--embeddings ollama` (default) targets `http://localhost:11434`.
 */
export async function openMnemo(path: string, flags: OpenFlags = {}): Promise<Mnemo> {
  const target = resolve(path);
  if (!existsSync(target)) {
    // Commander's async-action error propagation can swallow throws issued
    // before any await — emit + exit directly so the user always sees a
    // friendly message and the process exits non-zero.
    process.stderr.write(
      `${kleur.red('mnemo:')} file not found: ${target}\n  Run '${kleur.cyan(`mnemo init ${path}`)}' to create it first.\n`,
    );
    process.exit(1);
  }

  const agent = flags.agent ?? 'mnemo-cli';
  const provider = flags.embeddings ?? 'ollama';
  const adapter =
    provider === 'mock'
      ? new MockAdapter({ model: 'mock' })
      : new OllamaAdapter({
          baseUrl: flags.ollamaUrl,
          ...(flags.model !== undefined ? { model: flags.model } : {}),
        });

  return Mnemo.open(target, { agent, embeddings: adapter });
}

/** Print a value as JSON to stdout, with a trailing newline. */
export function emitJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, jsonReplacer, 2)}\n`);
}

/** Print one JSON value per line (NDJSON / JSONL). */
export function emitJsonl(rows: readonly unknown[]): void {
  for (const row of rows) {
    process.stdout.write(`${JSON.stringify(row, jsonReplacer)}\n`);
  }
}

/** Serialise Uint8Array as base64 so JSON consumers can round-trip embeddings. */
function jsonReplacer(_key: string, value: unknown): unknown {
  if (value instanceof Uint8Array) {
    return { __type: 'Uint8Array', base64: bufferToBase64(value) };
  }
  if (typeof value === 'bigint') return value.toString();
  return value;
}

function bufferToBase64(u8: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64');
  }
  // Fallback for non-Node (unused in CLI but safe).
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s);
}

/** Pretty-print a similarity score with a 3-decimal width. */
export function formatSimilarity(sim: number): string {
  return sim.toFixed(3).padStart(6, ' ');
}

/** Format a section header in cyan, padded with a separator. */
export function header(label: string): string {
  return kleur.bold().cyan(label);
}

/** Truncate a string to `max` chars, appending `…` if cut. */
export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

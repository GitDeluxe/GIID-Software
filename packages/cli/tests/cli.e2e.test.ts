/**
 * End-to-end tests for the `mnemo` CLI binary.
 *
 * Each test spawns the freshly-built `dist/index.js` via `node` in a child
 * process, using a unique temp file so tests don't collide.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CLI = resolve(__dirname, '..', 'dist', 'index.js');

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(args: readonly string[], opts: { timeout?: number } = {}): Promise<RunResult> {
  return new Promise((resolveP, rejectP) => {
    const child = spawn(process.execPath, [CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    const t = setTimeout(() => {
      child.kill('SIGKILL');
      rejectP(new Error(`CLI timed out after ${opts.timeout ?? 15_000}ms: ${args.join(' ')}`));
    }, opts.timeout ?? 15_000);
    child.on('exit', (code) => {
      clearTimeout(t);
      resolveP({ code: code ?? 0, stdout, stderr });
    });
    child.on('error', rejectP);
  });
}

let tmp: string;
let dbPath: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'mnemo-cli-test-'));
  dbPath = join(tmp, 'test.mnemo');
});
afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe('CLI E2E', () => {
  it('--version prints the version', async () => {
    const r = await run(['--version']);
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('--help mentions every registered command', async () => {
    const r = await run(['--help']);
    expect(r.code).toBe(0);
    for (const cmd of [
      'init',
      'show',
      'verify',
      'recall',
      'facts',
      'audit',
      'export',
      'stats',
      'migrate',
    ]) {
      expect(r.stdout).toContain(cmd);
    }
  });

  it('init creates a usable file (smoke loop)', async () => {
    const r = await run(['init', dbPath, '--agent', 'e2e']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('created');

    const show = await run(['show', dbPath]);
    expect(show.code).toBe(0);
    expect(show.stdout).toContain('lain_family');
    expect(show.stdout).toContain('@giid/lain-mnemo');
  });

  it('verify --json returns ok:true on a fresh file', async () => {
    await run(['init', dbPath]);
    const r = await run(['verify', dbPath, '--json']);
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.stdout) as { ok: boolean; checks: { ok: boolean }[] };
    expect(parsed.ok).toBe(true);
    expect(parsed.checks.every((c) => c.ok)).toBe(true);
  });

  it('stats --json returns the expected shape', async () => {
    await run(['init', dbPath]);
    const r = await run(['stats', dbPath, '--json']);
    expect(r.code).toBe(0);
    const stats = JSON.parse(r.stdout) as {
      counts: { entities: number; episodes: number; facts: number };
      meta: { lainFamily: string };
    };
    expect(stats.counts.entities).toBe(0);
    expect(stats.counts.episodes).toBe(0);
    expect(stats.counts.facts).toBe(0);
    expect(stats.meta.lainFamily).toBe('@giid/lain-mnemo');
  });

  it('facts --json returns [] on an empty file', async () => {
    await run(['init', dbPath]);
    const r = await run(['facts', dbPath, '--json']);
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.stdout) as { count: number; rows: unknown[] };
    expect(parsed.count).toBe(0);
    expect(parsed.rows).toEqual([]);
  });

  it('recall --json (mock embeddings) returns 0 hits on an empty file', async () => {
    await run(['init', dbPath]);
    const r = await run(['recall', dbPath, 'anything', '--embeddings', 'mock', '--json']);
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.stdout) as { count: number; results: unknown[] };
    expect(parsed.count).toBe(0);
  });

  it('export --format json --out <file> writes a parseable JSON dump', async () => {
    await run(['init', dbPath]);
    const out = join(tmp, 'dump.json');
    const r = await run(['export', dbPath, '--format', 'json', '--out', out]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('exported');
    const { readFileSync } = await import('node:fs');
    const dump = JSON.parse(readFileSync(out, 'utf8')) as Record<string, unknown[]>;
    expect(Object.keys(dump).sort()).toEqual([
      'contradictions',
      'entities',
      'episodes',
      'facts',
      'meta',
      'provenance',
    ]);
  });

  it('migrate on a fresh file is a no-op (same version)', async () => {
    await run(['init', dbPath]);
    const r = await run(['migrate', dbPath, '--json']);
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.stdout) as { file: string; sdk: string; message: string };
    expect(parsed.file).toBe(parsed.sdk);
    expect(parsed.message).toMatch(/nothing to do/);
  });

  it('audit on an unknown UUID exits non-zero with a friendly error', async () => {
    await run(['init', dbPath]);
    const r = await run(['audit', dbPath, '00000000-0000-7000-8000-000000000000']);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toMatch(/fact not found/);
  });

  it('reports a friendly error when the file does not exist', async () => {
    const r = await run(['show', join(tmp, 'does-not-exist.mnemo')]);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toMatch(/file not found/);
  });
});

/**
 * Runtime detection.
 *
 * Mnemo runs on four families of runtimes and uses two SQLite backends. The
 * choice is made at module-resolution time via the package `exports` map — but
 * we still detect the runtime explicitly because:
 *
 * 1. Some users force-load the Node bundle in Electron's renderer; we need to
 *    surface a useful error instead of crashing inside better-sqlite3.
 * 2. Telemetry, benchmarks and diagnostics need an unambiguous label.
 *
 * @packageDocumentation
 */

/** Supported runtime families. */
export type Runtime = 'node' | 'bun' | 'deno' | 'browser';

/**
 * Detect the current runtime.
 *
 * Lazy, side-effect-free, safe to call from module top-level.
 */
export function detectRuntime(): Runtime {
  // Bun first because it defines `process` too.
  // biome-ignore lint/suspicious/noExplicitAny: feature-detection ducks types.
  const g = globalThis as any;

  if (typeof g.Bun !== 'undefined') return 'bun';
  if (typeof g.Deno !== 'undefined') return 'deno';

  if (
    typeof g.process !== 'undefined' &&
    g.process?.versions?.node !== undefined &&
    typeof g.window === 'undefined'
  ) {
    return 'node';
  }

  return 'browser';
}

/** Cached for callers that need to read it many times in hot paths. */
export const RUNTIME: Runtime = detectRuntime();

/**
 * `true` when running in a JavaScript runtime that can load native modules
 * (better-sqlite3 specifically). Bun ships its own better-sqlite3-compatible
 * built-in but we still treat the npm package as the canonical backend in v1.
 */
export const HAS_NATIVE_BACKEND: boolean = RUNTIME === 'node' || RUNTIME === 'bun';

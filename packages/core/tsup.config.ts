import { defineConfig } from 'tsup';

/**
 * tsup configuration for @giid/lain-mnemo.
 *
 * Produces two entry points — Node and browser — selected at consumer
 * resolution time via the `exports` map in package.json. See
 * docs/ADR/0002-multi-runtime-strategy.md for the rationale.
 */
export default defineConfig([
  {
    entry: { 'index.node': 'src/index.node.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    clean: true,
    target: 'node20',
    platform: 'node',
    external: ['better-sqlite3'],
  },
  {
    entry: { 'index.browser': 'src/index.browser.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    sourcemap: true,
    clean: false,
    target: 'es2022',
    platform: 'browser',
    external: ['sql.js'],
  },
]);

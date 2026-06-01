import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['esm'],
  target: 'node20',
  clean: true,
  shims: true,
  sourcemap: true,
  banner: { js: '#!/usr/bin/env node' },
  // Don't bundle the workspace dep — let node resolve it at runtime.
  external: [
    '@giid/lain-mnemo',
    '@giid/lain-mnemo-client',
    '@giid/lain-mnemo-embeddings',
    '@giid/lain-mnemo-embeddings/mock',
    '@giid/lain-mnemo-embeddings/ollama',
    'better-sqlite3',
  ],
});

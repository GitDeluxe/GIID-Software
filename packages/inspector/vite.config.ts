import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Bundles to dist/ as flat files (inspector.js, inspector.css) so the CLI
// can serve them straight from disk without a build-time path resolver.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: 'index.html',
      output: {
        entryFileNames: 'inspector.js',
        chunkFileNames: 'inspector-[name].js',
        assetFileNames: (asset) => {
          if (asset.name?.endsWith('.css')) return 'inspector.css';
          return 'assets/[name][extname]';
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:7777',
    },
  },
});

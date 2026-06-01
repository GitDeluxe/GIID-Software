// Copy the built inspector bundle next to the CLI's dist/ so the embedded
// HTTP server can serve it from a stable, relative path at runtime.

import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '..', '..', 'inspector', 'dist');
const DEST = resolve(HERE, '..', 'dist', 'inspector-assets');

if (!existsSync(SRC)) {
  console.warn(
    `[cli] inspector dist not found at ${SRC} — skipping asset copy (run "pnpm --filter @giid/lain-mnemo-inspector build" first).`,
  );
  process.exit(0);
}

mkdirSync(DEST, { recursive: true });

let copied = 0;
for (const file of readdirSync(SRC)) {
  copyFileSync(join(SRC, file), join(DEST, file));
  copied++;
}
// biome-ignore lint/suspicious/noConsoleLog: build script output is meant for humans
console.log(`[cli] copied ${copied} inspector asset(s) into ${DEST}`);

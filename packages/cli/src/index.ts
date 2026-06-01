/**
 * `mnemo` — CLI entry point.
 *
 * Sub-commands are registered in `./commands/*` and assembled here. Run
 * `mnemo --help` for usage.
 *
 * @packageDocumentation
 */

import { Command } from 'commander';
import kleur from 'kleur';
import { registerAudit } from './commands/audit.js';
import { registerContradict } from './commands/contradict.js';
import { registerExport } from './commands/export.js';
import { registerFacts } from './commands/facts.js';
import { registerInit } from './commands/init.js';
import { registerInspect } from './commands/inspect.js';
import { registerMigrate } from './commands/migrate.js';
import { registerRecall } from './commands/recall.js';
import { registerShow } from './commands/show.js';
import { registerStats } from './commands/stats.js';
import { registerVerify } from './commands/verify.js';

const program = new Command();

program
  .name('mnemo')
  .description(
    [
      'Mnemo — the AI memory you actually own.',
      `Part of the ${kleur.cyan('@giid/lain-*')} ecosystem.`,
      `Docs: ${kleur.cyan('https://mnemo.giid.fr')}`,
    ].join('\n'),
  )
  .version('0.1.0');

registerInit(program);
registerShow(program);
registerVerify(program);
registerRecall(program);
registerFacts(program);
registerAudit(program);
registerExport(program);
registerStats(program);
registerMigrate(program);
registerInspect(program);
registerContradict(program);

// Sub-commands shipping in upcoming sprints:
//   fork/merge (v1.5)
// Tracked by CDC §7.

program.parseAsync(process.argv).catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`${kleur.red('mnemo:')} ${message}\n`);
  process.exit(1);
});

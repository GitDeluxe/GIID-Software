/**
 * `mnemo verify <path>` — sanity-check a .mnemo file.
 *
 * Checks performed:
 *   - File opens with magic-header validation (lain_family + schema_version).
 *   - Every reserved mnemo_meta key is present and well-formed.
 *   - Every non-null `embedding` BLOB has the right byte length.
 *   - Foreign keys resolve (PRAGMA foreign_key_check returns 0 rows).
 *   - sqlite_master integrity check (PRAGMA integrity_check returns 'ok').
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { openFile } from '@giid/lain-mnemo';
import type { Command } from 'commander';
import kleur from 'kleur';

interface VerifyReport {
  file: string;
  ok: boolean;
  checks: Array<{ name: string; ok: boolean; detail?: string }>;
}

export function registerVerify(program: Command): void {
  program
    .command('verify')
    .description('Check a .mnemo file for integrity and schema compliance')
    .argument('<path>', 'path to the .mnemo file')
    .option('--json', 'emit JSON instead of human-readable output', false)
    .action(async (path: string, opts: { json: boolean }) => {
      const target = resolve(path);
      if (!existsSync(target)) {
        process.stderr.write(
          `${kleur.red('mnemo:')} file not found: ${target}\n  Run '${kleur.cyan(`mnemo init ${path}`)}' to create it first.\n`,
        );
        process.exit(1);
      }
      const report: VerifyReport = { file: target, ok: true, checks: [] };

      const db = await openFile(target);
      const meta = db.meta();
      const expectedDim = meta.embeddingDim;

      // Check 1: integrity_check.
      const integrity = db.prepare('PRAGMA integrity_check').all<{ integrity_check: string }>();
      const integrityOk = integrity.length === 1 && integrity[0]?.integrity_check === 'ok';
      report.checks.push({
        name: 'integrity_check',
        ok: integrityOk,
        ...(integrityOk ? {} : { detail: integrity.map((r) => r.integrity_check).join('; ') }),
      });

      // Check 2: foreign_key_check.
      const fkViolations = db.prepare('PRAGMA foreign_key_check').all();
      report.checks.push({
        name: 'foreign_key_check',
        ok: fkViolations.length === 0,
        ...(fkViolations.length === 0 ? {} : { detail: `${fkViolations.length} violation(s)` }),
      });

      // Check 3: episode embedding dimensions.
      const epiBadDim = db
        .prepare(
          'SELECT COUNT(*) AS n FROM episodes WHERE embedding IS NOT NULL AND length(embedding) <> ?',
        )
        .get<{ n: number }>(expectedDim * 4);
      report.checks.push({
        name: 'episodes.embedding dim',
        ok: (epiBadDim?.n ?? 0) === 0,
        ...((epiBadDim?.n ?? 0) === 0
          ? {}
          : { detail: `${epiBadDim?.n} rows have wrong byte length` }),
      });

      // Check 4: fact embedding dimensions.
      const factBadDim = db
        .prepare(
          'SELECT COUNT(*) AS n FROM facts WHERE value_embedding IS NOT NULL AND length(value_embedding) <> ?',
        )
        .get<{ n: number }>(expectedDim * 4);
      report.checks.push({
        name: 'facts.value_embedding dim',
        ok: (factBadDim?.n ?? 0) === 0,
        ...((factBadDim?.n ?? 0) === 0
          ? {}
          : { detail: `${factBadDim?.n} rows have wrong byte length` }),
      });

      // Check 5: UUID uniqueness (within and across the three tables). Defends
      // against accidental dual-import of overlapping data.
      const dupQueries: { name: string; sql: string }[] = [
        {
          name: 'entities.uuid unique',
          sql: 'SELECT COUNT(*) AS n FROM (SELECT uuid FROM entities GROUP BY uuid HAVING COUNT(*) > 1)',
        },
        {
          name: 'episodes.uuid unique',
          sql: 'SELECT COUNT(*) AS n FROM (SELECT uuid FROM episodes GROUP BY uuid HAVING COUNT(*) > 1)',
        },
        {
          name: 'facts.uuid unique',
          sql: 'SELECT COUNT(*) AS n FROM (SELECT uuid FROM facts GROUP BY uuid HAVING COUNT(*) > 1)',
        },
        {
          name: 'cross-table uuid disjoint',
          sql: `SELECT COUNT(*) AS n FROM (
                  SELECT uuid FROM entities
                  UNION ALL SELECT uuid FROM episodes
                  UNION ALL SELECT uuid FROM facts
                ) GROUP BY uuid HAVING COUNT(*) > 1`,
        },
      ];
      for (const q of dupQueries) {
        const n = db.prepare(q.sql).get<{ n: number }>()?.n ?? 0;
        report.checks.push({
          name: q.name,
          ok: n === 0,
          ...(n === 0 ? {} : { detail: `${n} duplicate(s) detected` }),
        });
      }

      // Check 6: every fact has at least one provenance row. Mnemo's
      // auditability promise depends on this invariant.
      const factsWithoutProvenance =
        db
          .prepare(
            'SELECT COUNT(*) AS n FROM facts WHERE NOT EXISTS (SELECT 1 FROM provenance WHERE provenance.fact_id = facts.id)',
          )
          .get<{ n: number }>()?.n ?? 0;
      report.checks.push({
        name: 'facts have provenance',
        ok: factsWithoutProvenance === 0,
        ...(factsWithoutProvenance === 0
          ? {}
          : { detail: `${factsWithoutProvenance} fact(s) without any provenance row` }),
      });

      db.close();

      report.ok = report.checks.every((c) => c.ok);

      if (opts.json) {
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        process.exit(report.ok ? 0 : 1);
      }

      process.stdout.write(`${kleur.bold(`mnemo verify — ${target}`)}\n\n`);
      for (const c of report.checks) {
        const mark = c.ok ? kleur.green('✓') : kleur.red('✗');
        const tail = c.detail !== undefined ? kleur.dim(`  (${c.detail})`) : '';
        process.stdout.write(`  ${mark} ${c.name}${tail}\n`);
      }
      process.stdout.write(
        `\n${report.ok ? kleur.green('OK — file is valid.') : kleur.red('FAILED — see above.')}\n`,
      );
      process.exit(report.ok ? 0 : 1);
    });
}

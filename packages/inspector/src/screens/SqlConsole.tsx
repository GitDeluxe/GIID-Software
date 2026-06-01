import type React from 'react';
import { useState } from 'react';
import { api } from '../api';

const EXAMPLES: { label: string; sql: string }[] = [
  {
    label: 'Counts per table',
    sql: "SELECT 'entities' AS t, COUNT(*) AS n FROM entities\nUNION ALL SELECT 'episodes', COUNT(*) FROM episodes\nUNION ALL SELECT 'facts',    COUNT(*) FROM facts;",
  },
  {
    label: 'Top actors',
    sql: 'SELECT actor, COUNT(*) AS n FROM episodes\nWHERE actor IS NOT NULL\nGROUP BY actor ORDER BY n DESC LIMIT 10;',
  },
  { label: 'Active facts with provenance', sql: 'SELECT * FROM v_fact_with_provenance LIMIT 20;' },
  { label: 'Recent episodes', sql: 'SELECT * FROM v_recent_episodes LIMIT 20;' },
];

export function SqlConsole(): React.ReactElement {
  const [sql, setSql] = useState(EXAMPLES[0]?.sql ?? '');
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  async function run(): Promise<void> {
    setRunning(true);
    setError(null);
    try {
      const r = await api.sql(sql);
      setRows(r.rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setRows(null);
    } finally {
      setRunning(false);
    }
  }

  const columns =
    rows !== null && rows.length > 0 ? Object.keys(rows[0] as Record<string, unknown>) : [];

  return (
    <div className="p-6 grid gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">SQL Console</h2>
        <div className="flex gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => setSql(ex.sql)}
              className="text-xs px-2 py-1 rounded border border-zinc-800 text-zinc-300 hover:bg-zinc-800"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded border border-zinc-800 bg-zinc-950">
        <textarea
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          className="w-full bg-transparent p-3 font-mono text-sm outline-none resize-y min-h-32"
          spellCheck={false}
          placeholder="SELECT ..."
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={run}
          disabled={running || sql.trim().length === 0}
          className="px-4 py-1.5 rounded bg-zinc-100 text-zinc-900 text-sm font-medium hover:bg-white disabled:opacity-50"
        >
          {running ? 'Running…' : 'Run'}
        </button>
        <span className="text-xs text-zinc-500">
          read-only: SELECT / WITH / PRAGMA only — writes are rejected at the API layer.
        </span>
      </div>

      {error !== null && (
        <div className="rounded border border-red-900 bg-red-950/40 text-red-200 p-3 text-sm font-mono whitespace-pre-wrap">
          {error}
        </div>
      )}

      {rows !== null && (
        <div className="rounded border border-zinc-800 overflow-auto max-h-[60vh]">
          {rows.length === 0 ? (
            <p className="p-3 text-zinc-500 text-sm">0 rows</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 sticky top-0">
                <tr>
                  {columns.map((c) => (
                    <th key={c} className="px-3 py-2 text-left text-zinc-400 font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: SQL output rows have no stable id
                  <tr key={i} className="border-t border-zinc-800 align-top">
                    {columns.map((c) => (
                      <td
                        key={c}
                        className="px-3 py-1.5 font-mono text-xs whitespace-pre-wrap break-words max-w-md"
                      >
                        {renderCell((row as Record<string, unknown>)[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function renderCell(v: unknown): string {
  if (v === null || v === undefined) return '∅';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'bigint') return v.toString();
  return JSON.stringify(v);
}

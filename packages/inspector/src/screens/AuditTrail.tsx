import type React from 'react';
import { useEffect, useState } from 'react';
import { type AuditRowApi, api } from '../api';
import { ErrorBanner, Loading } from './Dashboard';

const OPERATIONS = ['create', 'reinforce', 'contradict', 'retire', 'forget', 'fork', 'merge'];

export function AuditTrail(): React.ReactElement {
  const [rows, setRows] = useState<AuditRowApi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [agent, setAgent] = useState('');
  const [operation, setOperation] = useState('');

  useEffect(() => {
    setRows(null);
    api
      .audit({ agent, operation })
      .then((r) => setRows(r.rows))
      .catch((e: Error) => setError(e.message));
  }, [agent, operation]);

  if (error !== null) return <ErrorBanner message={error} />;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4 gap-3">
        <h2 className="text-lg font-semibold">Audit Trail</h2>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="filter by agent"
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm w-40"
          />
          <select
            value={operation}
            onChange={(e) => setOperation(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm"
          >
            <option value="">all operations</option>
            {OPERATIONS.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
        </div>
      </div>

      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-zinc-500 text-sm">no provenance rows match</p>
      ) : (
        <div className="rounded border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2">when</th>
                <th className="px-3 py-2">agent</th>
                <th className="px-3 py-2">operation</th>
                <th className="px-3 py-2">fact</th>
                <th className="px-3 py-2">episode</th>
                <th className="px-3 py-2">notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-zinc-800 hover:bg-zinc-900/40 align-top">
                  <td className="px-3 py-1.5 font-mono text-xs text-zinc-500 whitespace-nowrap">
                    {r.created_at.replace('T', ' ').replace(/\.\d+Z$/, 'Z')}
                  </td>
                  <td className="px-3 py-1.5 text-zinc-300">{r.agent}</td>
                  <td className="px-3 py-1.5">
                    <OperationBadge op={r.operation} />
                  </td>
                  <td className="px-3 py-1.5 text-xs">
                    {r.fact_uuid !== null ? (
                      <>
                        <span className="font-mono text-zinc-500">{r.fact_uuid.slice(0, 8)}</span>
                        <span className="text-zinc-400 ml-2">
                          {r.entity}
                          <span className="text-zinc-600">·{r.predicate}=</span>
                          {r.value}
                        </span>
                      </>
                    ) : (
                      <span className="text-zinc-600">purged</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-xs text-zinc-500">
                    {r.episode_id !== null ? `#${r.episode_id}` : '·'}
                  </td>
                  <td className="px-3 py-1.5 text-xs text-zinc-400">
                    {r.notes ?? <span className="text-zinc-600">·</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OperationBadge({ op }: { op: string }): React.ReactElement {
  const palette: Record<string, string> = {
    create: 'bg-emerald-900/40 text-emerald-300 border-emerald-800',
    reinforce: 'bg-blue-900/40 text-blue-300 border-blue-800',
    contradict: 'bg-amber-900/40 text-amber-300 border-amber-800',
    retire: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    forget: 'bg-red-900/40 text-red-300 border-red-800',
    fork: 'bg-violet-900/40 text-violet-300 border-violet-800',
    merge: 'bg-violet-900/40 text-violet-300 border-violet-800',
  };
  const cls = palette[op] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700';
  return <span className={`inline-block px-2 py-0.5 rounded text-xs border ${cls}`}>{op}</span>;
}

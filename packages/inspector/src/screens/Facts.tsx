import type React from 'react';
import { useEffect, useState } from 'react';
import { type FactRow, api } from '../api';
import { ErrorBanner, Loading } from './Dashboard';

export function Facts(): React.ReactElement {
  const [rows, setRows] = useState<FactRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entity, setEntity] = useState('');
  const [status, setStatus] = useState('active');

  useEffect(() => {
    setRows(null);
    api
      .facts({ entity, status })
      .then((r) => setRows(r.rows))
      .catch((e: Error) => setError(e.message));
  }, [entity, status]);

  if (error !== null) return <ErrorBanner message={error} />;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4 gap-3">
        <h2 className="text-lg font-semibold">Facts</h2>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="filter by entity"
            value={entity}
            onChange={(e) => setEntity(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm w-40"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm"
          >
            <option value="active">active</option>
            <option value="contradicted">contradicted</option>
            <option value="retired">retired</option>
            <option value="forgotten">forgotten</option>
            <option value="*">all</option>
          </select>
        </div>
      </div>
      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-zinc-500 text-sm">no facts match</p>
      ) : (
        <div className="rounded border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2">entity</th>
                <th className="px-3 py-2">predicate</th>
                <th className="px-3 py-2">value</th>
                <th className="px-3 py-2 text-right">support</th>
                <th className="px-3 py-2 text-right">confidence</th>
                <th className="px-3 py-2">status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.uuid} className="border-t border-zinc-800 hover:bg-zinc-900/40">
                  <td className="px-3 py-1.5 font-medium">
                    {r.entity}
                    <span className="text-zinc-500 text-xs ml-1">({r.entity_kind})</span>
                  </td>
                  <td className="px-3 py-1.5 font-mono text-zinc-300">{r.predicate}</td>
                  <td className="px-3 py-1.5">{r.value}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">×{r.support}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {(r.confidence * 100).toFixed(0)}%
                  </td>
                  <td className="px-3 py-1.5">
                    <StatusBadge status={r.status} />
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

function StatusBadge({ status }: { status: string }): React.ReactElement {
  const palette: Record<string, string> = {
    active: 'bg-emerald-900/40 text-emerald-300 border-emerald-800',
    contradicted: 'bg-amber-900/40 text-amber-300 border-amber-800',
    retired: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    forgotten: 'bg-red-900/40 text-red-300 border-red-800',
  };
  const cls = palette[status] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700';
  return <span className={`inline-block px-2 py-0.5 rounded text-xs border ${cls}`}>{status}</span>;
}

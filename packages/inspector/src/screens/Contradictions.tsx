import type React from 'react';
import { useEffect, useState } from 'react';
import { type ContradictionRowApi, api } from '../api';
import { ErrorBanner, Loading } from './Dashboard';

export function Contradictions(): React.ReactElement {
  const [rows, setRows] = useState<ContradictionRowApi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unresolvedOnly, setUnresolvedOnly] = useState(false);

  useEffect(() => {
    setRows(null);
    api
      .contradictions(unresolvedOnly)
      .then((r) => setRows(r.rows))
      .catch((e: Error) => setError(e.message));
  }, [unresolvedOnly]);

  if (error !== null) return <ErrorBanner message={error} />;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4 gap-3">
        <h2 className="text-lg font-semibold">Contradictions</h2>
        <label className="text-sm text-zinc-400 flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={unresolvedOnly}
            onChange={(e) => setUnresolvedOnly(e.target.checked)}
            className="accent-zinc-100"
          />
          unresolved only
        </label>
      </div>

      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-zinc-500 text-sm">
          no contradictions {unresolvedOnly ? 'pending resolution' : 'recorded'}
        </p>
      ) : (
        <div className="rounded border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2">detected_at</th>
                <th className="px-3 py-2">fact A</th>
                <th className="px-3 py-2">fact B</th>
                <th className="px-3 py-2">resolution</th>
                <th className="px-3 py-2">resolved_by</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-zinc-800 hover:bg-zinc-900/40 align-top">
                  <td className="px-3 py-1.5 font-mono text-xs text-zinc-500 whitespace-nowrap">
                    {r.detected_at.replace('T', ' ').replace(/\.\d+Z$/, 'Z')}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-xs">{shortUuid(r.fact_a_uuid)}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{shortUuid(r.fact_b_uuid)}</td>
                  <td className="px-3 py-1.5">
                    <ResolutionBadge resolution={r.resolution} />
                  </td>
                  <td className="px-3 py-1.5 text-zinc-300">{r.resolved_by ?? '·'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function shortUuid(u: string | null): string {
  if (u === null) return '∅';
  return `${u.slice(0, 8)}…${u.slice(-4)}`;
}

function ResolutionBadge({ resolution }: { resolution: string | null }): React.ReactElement {
  const palette: Record<string, string> = {
    a_wins: 'bg-emerald-900/40 text-emerald-300 border-emerald-800',
    b_wins: 'bg-emerald-900/40 text-emerald-300 border-emerald-800',
    both_valid: 'bg-blue-900/40 text-blue-300 border-blue-800',
    unresolved: 'bg-amber-900/40 text-amber-300 border-amber-800',
  };
  const label = resolution ?? 'unresolved';
  const cls = palette[label] ?? 'bg-zinc-800 text-zinc-400 border-zinc-700';
  return <span className={`inline-block px-2 py-0.5 rounded text-xs border ${cls}`}>{label}</span>;
}

import type React from 'react';
import { useEffect, useState } from 'react';
import { type EpisodeRow, api } from '../api';
import { ErrorBanner, Loading } from './Dashboard';

export function Episodes(): React.ReactElement {
  const [rows, setRows] = useState<EpisodeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actor, setActor] = useState('');
  const [agent, setAgent] = useState('');

  useEffect(() => {
    setRows(null);
    api
      .episodes({ actor, agent })
      .then((r) => setRows(r.rows))
      .catch((e: Error) => setError(e.message));
  }, [actor, agent]);

  if (error !== null) return <ErrorBanner message={error} />;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4 gap-3">
        <h2 className="text-lg font-semibold">Episodes</h2>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="filter by actor"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm w-40"
          />
          <input
            type="text"
            placeholder="filter by agent"
            value={agent}
            onChange={(e) => setAgent(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm w-40"
          />
        </div>
      </div>
      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-zinc-500 text-sm">no episodes match</p>
      ) : (
        <div className="rounded border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2">occurred_at</th>
                <th className="px-3 py-2">agent</th>
                <th className="px-3 py-2">actor</th>
                <th className="px-3 py-2">content</th>
                <th className="px-3 py-2 text-right">conf</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-zinc-800 hover:bg-zinc-900/40 align-top">
                  <td className="px-3 py-1.5 font-mono text-zinc-500 text-xs whitespace-nowrap">
                    {r.occurred_at.replace('T', ' ').replace(/\.\d+Z$/, 'Z')}
                  </td>
                  <td className="px-3 py-1.5 text-zinc-400">{r.agent}</td>
                  <td className="px-3 py-1.5 text-zinc-300">{r.actor ?? '·'}</td>
                  <td className="px-3 py-1.5">{r.content}</td>
                  <td className="px-3 py-1.5 text-right text-zinc-400 tabular-nums">
                    {(r.confidence * 100).toFixed(0)}%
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

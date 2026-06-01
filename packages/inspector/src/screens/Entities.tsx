import type React from 'react';
import { useEffect, useState } from 'react';
import { type EntityRow, api } from '../api';
import { ErrorBanner, Loading } from './Dashboard';

export function Entities(): React.ReactElement {
  const [rows, setRows] = useState<EntityRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState('');

  useEffect(() => {
    setRows(null);
    api
      .entities(kindFilter)
      .then((r) => setRows(r.rows))
      .catch((e: Error) => setError(e.message));
  }, [kindFilter]);

  if (error !== null) return <ErrorBanner message={error} />;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Entities</h2>
        <input
          type="text"
          placeholder="filter by kind"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded px-3 py-1 text-sm w-48"
        />
      </div>
      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-zinc-500 text-sm">no entities</p>
      ) : (
        <div className="rounded border border-zinc-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-left text-zinc-400">
              <tr>
                <th className="px-3 py-2">name</th>
                <th className="px-3 py-2">kind</th>
                <th className="px-3 py-2">uuid</th>
                <th className="px-3 py-2">aliases</th>
                <th className="px-3 py-2">created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-zinc-800 hover:bg-zinc-900/40">
                  <td className="px-3 py-1.5 font-medium">{r.name}</td>
                  <td className="px-3 py-1.5 text-zinc-400">{r.kind}</td>
                  <td className="px-3 py-1.5 font-mono text-zinc-500 text-xs">
                    {r.uuid.slice(0, 8)}…
                  </td>
                  <td className="px-3 py-1.5 text-zinc-400 text-xs">{r.aliases ?? ''}</td>
                  <td className="px-3 py-1.5 text-zinc-500 text-xs">{r.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

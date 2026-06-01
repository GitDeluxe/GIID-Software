import type React from 'react';
import { useEffect, useState } from 'react';
import { type Stats, api } from '../api';

export function Dashboard(): React.ReactElement {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error !== null) return <ErrorBanner message={error} />;
  if (stats === null) return <Loading />;

  return (
    <div className="p-6 grid gap-6">
      <section>
        <h2 className="text-xs uppercase text-zinc-500 tracking-widest mb-3">Counts</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(stats.counts).map(([k, n]) => (
            <Card key={k} label={k} value={n.toLocaleString()} />
          ))}
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-6">
        <Panel title="Meta">
          <Kv k="schema_version" v={stats.meta.schemaVersion} />
          <Kv k="embedding_model" v={stats.meta.embeddingModel} />
          <Kv k="embedding_dim" v={String(stats.meta.embeddingDim)} />
          <Kv k="created_at" v={stats.meta.createdAt} />
          <Kv k="mnemo_version" v={stats.meta.mnemoVersion} />
          <Kv k="lain_family" v={stats.meta.lainFamily} />
        </Panel>

        <Panel title="Facts by status">
          {stats.factsByStatus.length === 0 ? (
            <p className="text-zinc-500 text-sm">no facts yet</p>
          ) : (
            stats.factsByStatus.map((s) => <Kv key={s.status} k={s.status} v={String(s.n)} />)
          )}
        </Panel>
      </section>

      <Panel title="Top agents">
        {stats.agents.length === 0 ? (
          <p className="text-zinc-500 text-sm">no episodes yet</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-500">
              <tr>
                <th className="py-1">agent</th>
                <th className="py-1 text-right">episodes</th>
              </tr>
            </thead>
            <tbody>
              {stats.agents.map((a) => (
                <tr key={a.agent} className="border-t border-zinc-800">
                  <td className="py-1 font-mono">{a.agent}</td>
                  <td className="py-1 text-right">{a.n.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="text-xs uppercase tracking-widest text-zinc-500">{label}</div>
      <div className="text-2xl font-semibold mt-1 tabular-nums">{value}</div>
    </div>
  );
}

function Panel({
  title,
  children,
}: { title: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
      <h3 className="text-xs uppercase text-zinc-500 tracking-widest mb-3">{title}</h3>
      <div className="grid gap-1">{children}</div>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }): React.ReactElement {
  return (
    <div className="grid grid-cols-3 text-sm">
      <span className="text-zinc-500">{k}</span>
      <span className="col-span-2 font-mono break-all">{v}</span>
    </div>
  );
}

export function Loading(): React.ReactElement {
  return <div className="p-6 text-zinc-500 text-sm">Loading…</div>;
}

export function ErrorBanner({ message }: { message: string }): React.ReactElement {
  return (
    <div className="p-6">
      <div className="rounded border border-red-900 bg-red-950/40 text-red-200 p-3 text-sm">
        {message}
      </div>
    </div>
  );
}

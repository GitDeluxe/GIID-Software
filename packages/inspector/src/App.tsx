import type React from 'react';
import { useState } from 'react';
import { AuditTrail } from './screens/AuditTrail';
import { Contradictions } from './screens/Contradictions';
import { Dashboard } from './screens/Dashboard';
import { Entities } from './screens/Entities';
import { Episodes } from './screens/Episodes';
import { Facts } from './screens/Facts';
import { SqlConsole } from './screens/SqlConsole';

type Screen = 'dashboard' | 'entities' | 'episodes' | 'facts' | 'contradictions' | 'audit' | 'sql';

const TABS: { id: Screen; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'entities', label: 'Entities' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'facts', label: 'Facts' },
  { id: 'contradictions', label: 'Contradictions' },
  { id: 'audit', label: 'Audit Trail' },
  { id: 'sql', label: 'SQL Console' },
];

export function App(): React.ReactElement {
  const [screen, setScreen] = useState<Screen>('dashboard');

  return (
    <div className="flex flex-col h-full">
      <header className="border-b border-zinc-800 bg-zinc-900/60 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-lg font-semibold tracking-tight">Mnemo</span>
          <span className="text-xs uppercase tracking-widest text-zinc-500">Inspector</span>
          <span className="text-xs text-zinc-600 ml-2 border border-zinc-800 rounded px-2 py-0.5">
            read-only
          </span>
        </div>
        <nav className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setScreen(t.id)}
              className={`px-3 py-1.5 rounded text-sm transition-colors ${screen === t.id ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-300 hover:bg-zinc-800'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 overflow-auto">
        {screen === 'dashboard' && <Dashboard />}
        {screen === 'entities' && <Entities />}
        {screen === 'episodes' && <Episodes />}
        {screen === 'facts' && <Facts />}
        {screen === 'contradictions' && <Contradictions />}
        {screen === 'audit' && <AuditTrail />}
        {screen === 'sql' && <SqlConsole />}
      </main>

      <footer className="border-t border-zinc-800 bg-zinc-900/60 px-6 py-2 text-xs text-zinc-500 flex justify-between">
        <span>
          part of <code className="text-zinc-400">@giid/lain-*</code> ecosystem
        </span>
        <span>
          <a
            href="https://mnemo.giid.fr"
            target="_blank"
            rel="noreferrer"
            className="hover:text-zinc-300"
          >
            mnemo.giid.fr
          </a>
        </span>
      </footer>
    </div>
  );
}

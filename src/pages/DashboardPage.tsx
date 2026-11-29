import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useWorkspace } from '../contexts/WorkspaceContext';
import type { UsagePayload } from '../types';

export default function DashboardPage() {
  const { profile, conversations } = useWorkspace();
  const [usage, setUsage] = useState<UsagePayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<UsagePayload>('/api/usage')
      .then(setUsage)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const max = Math.max(1, ...(usage?.byDay.map((d) => d.tokens) || [1]));

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-white/45">Usage for {profile?.display_name || 'your workspace'}.</p>
        {loading && <p className="mt-8 text-sm text-white/40">Loading usage…</p>}
        {error && <p className="mt-8 text-sm text-rose-300">{error}</p>}
        {usage && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Plan" value={usage.plan} />
              <Stat label="Today" value={`${usage.usedToday}/${usage.limit}`} />
              <Stat label="Chats logged" value={String(usage.totals.chats)} />
              <Stat label="Tokens" value={usage.totals.tokens.toLocaleString()} />
            </div>
            <section className="mt-4 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
              <div className="flex items-end justify-between">
                <h2 className="text-sm text-white">Last 7 days</h2>
                <Link to="/plans" className="text-xs text-cyan-200/80">Change plan</Link>
              </div>
              <div className="mt-4 flex h-32 items-end gap-2">
                {usage.byDay.map((d) => (
                  <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                    <div className="w-full rounded-t-lg bg-gradient-to-t from-cyan-300/70 to-violet-400/80" style={{ height: `${Math.max(6, (d.tokens / max) * 100)}%` }} />
                    <span className="text-[10px] text-white/35">{d.day.slice(5)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-violet-400" style={{ width: `${Math.min(100, (usage.usedToday / usage.limit) * 100)}%` }} />
              </div>
              <p className="mt-2 text-xs text-white/40">{usage.usedToday} of {usage.limit} messages used today.</p>
            </section>
            <section className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
                <h2 className="text-sm text-white">Recent conversations</h2>
                {conversations.length === 0 && <p className="mt-3 text-sm text-white/35">No conversations yet. Start one from Home.</p>}
                <ul className="mt-2 space-y-2">
                  {conversations.slice(0, 6).map((c) => (
                    <li key={c.id}><Link to={`/c/${c.id}`} className="text-sm text-white/75 hover:text-white">{c.title}</Link></li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
                <h2 className="text-sm text-white">Recent events</h2>
                {usage.recent.length === 0 && <p className="mt-3 text-sm text-white/35">No usage yet.</p>}
                <ul className="mt-2 space-y-2">
                  {usage.recent.map((e) => (
                    <li key={e.id} className="flex justify-between text-sm text-white/65">
                      <span>{e.event_type} · {e.provider || e.model || '—'}</span>
                      <span className="text-white/35">{e.tokens || 0} tok</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
      <div className="text-[11px] uppercase tracking-[0.14em] text-white/35">{label}</div>
      <div className="mt-1 font-display text-2xl capitalize tracking-tight">{value}</div>
    </div>
  );
}

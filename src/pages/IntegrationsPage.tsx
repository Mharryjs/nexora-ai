import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import type { Integration } from '../types';

export default function IntegrationsPage() {
  const { push } = useToast();
  const [items, setItems] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [active, setActive] = useState<Integration | null>(null);
  const [workspace, setWorkspace] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    setLoading(true);
    api<Integration[]>('/api/integrations')
      .then((rows) => { setItems(rows); setError(''); })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  async function save(status: 'connected' | 'available') {
    if (!active) return;
    setBusy(true);
    try {
      await api('/api/integrations', { method: 'PUT', body: JSON.stringify({ id: active.id, status, workspace, note }) });
      push(status === 'connected' ? 'Connection saved' : 'Disconnected');
      setActive(null);
      load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not update', 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Integrations</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-white/45">Save the workspace you want each tool pointed at. Live sync needs provider credentials, which are not configured here — connecting still stores a real preference on your account.</p>
        {loading && <p className="mt-8 text-sm text-white/40">Loading integrations…</p>}
        {error && <p className="mt-8 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <article key={item.id} className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] text-white">{item.label}</h2>
                  <p className="mt-1 text-sm leading-5 text-white/45">{item.blurb}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${item.status === 'connected' ? 'bg-cyan-300/15 text-cyan-100' : 'bg-white/5 text-white/40'}`}>{item.status === 'connected' ? 'Connected' : 'Available'}</span>
              </div>
              {item.status === 'connected' && item.config?.workspace && <p className="mt-3 text-xs text-white/50">Workspace · {item.config.workspace}</p>}
              <button className="mt-4 h-9 rounded-xl border border-white/10 px-3 text-sm hover:bg-white/[0.04]" onClick={() => { setActive(item); setWorkspace(item.config?.workspace || ''); setNote(item.config?.note || ''); }}>
                {item.status === 'connected' ? 'Manage' : 'Connect'}
              </button>
            </article>
          ))}
        </div>
      </div>
      {active && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 px-4" onClick={() => setActive(null)}>
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#17171e] p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-lg">{active.label}</h2>
            <p className="mt-1 text-sm text-white/45">This does not call {active.label}. It records where you want NEXORA aimed when a provider is linked later.</p>
            <label className="mt-4 block text-xs text-white/45">Workspace or account</label>
            <input value={workspace} onChange={(e) => setWorkspace(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm outline-none" placeholder="studio-team" />
            <label className="mt-3 block text-xs text-white/45">Note</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 h-20 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" />
            <div className="mt-4 flex gap-2">
              <button disabled={busy} onClick={() => save('connected')} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white text-sm text-black disabled:opacity-50">{busy && <Loader2 size={14} className="animate-spin" />}Save connection</button>
              {active.status === 'connected' && <button disabled={busy} onClick={() => save('available')} className="h-10 rounded-xl border border-white/10 px-3 text-sm">Disconnect</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

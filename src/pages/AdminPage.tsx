import { useEffect, useRef, useState } from 'react';
import { api, authHeaders } from '../lib/api';
import { useSite, type SiteSettings } from '../contexts/SiteContext';

import { useToast } from '../contexts/ToastContext';
import { useWorkspace } from '../contexts/WorkspaceContext';

type AdminUser = {
  user_id: string;
  email: string | null;
  display_name: string;
  role: string;
  plan: string;
  chats: number;
  tokens: number;
  events: number;
  limit: number;
};

type Payload = {
  users: AdminUser[];
  byPlan: Record<string, number>;
  totals: { users: number; tokens: number; conversations: number; events: number };
  recent: { id: number; event_type: string; user_id: string; tokens: number; created_at: string }[];
  tickets: { id: number; email: string | null; subject: string; body: string; status: string; created_at: string }[];
  owner?: boolean;
  adminEmailConfigured?: boolean;
  gemini?: { provider: string; model: string; configured: boolean; status: string };
  adminPasswordConfigured?: boolean;
};

export default function AdminPage() {
  const { profile, refresh } = useWorkspace();
  const { push } = useToast();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState('dashboard');
  const [metrics, setMetrics] = useState<{ dau?: number; wau?: number; messages?: number; sessionsEnded?: number; note?: string } | null>(null);

  function load() {
    api<Payload>('/api/admin')
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }
  const owner = (profile?.email || '').toLowerCase() === 'sswiftsite@gmail.com';
  useEffect(() => {
    if (!owner) { setLoading(false); return; }
    load();
    api<{ dau?: number; wau?: number; messages?: number; sessionsEnded?: number; note?: string }>('/api/analytics').then(setMetrics).catch(() => setMetrics(null));
  }, [owner]);

  if (owner) return <NexoraConsole name={profile?.display_name || 'Swiftsite'} />;

  if (profile && !owner) {
    return (
      <div className="grid h-full place-items-center px-6 text-center">
        <div>
          <h1 className="font-display text-2xl">Access Denied</h1>
          <p className="mt-2 text-sm text-white/60">Access Denied: Only sswiftsite@gmail.com has owner privileges</p>
        </div>
      </div>
    );
  }

  async function update(user_id: string, patch: { plan?: string; role?: string; suspended?: boolean; custom_daily_limit?: number }) {
    try {
      await api('/api/admin', { method: 'PUT', body: JSON.stringify({ user_id, ...patch }) });
      push('Updated');
      load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Update failed', 'err');
    }
  }

  return (
    <div className="flex h-full overflow-hidden bg-[#060b13] text-white">
      <aside className="no-scrollbar hidden w-60 shrink-0 overflow-y-auto border-r border-white/10 bg-[#08101c]/80 p-4 backdrop-blur-xl md:block">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-violet-500 text-sm font-semibold text-black">{(profile?.display_name || 'S').slice(0, 1)}</div>
          <div>
            <p className="text-sm text-white">Hi, {profile?.display_name || 'Swiftsite'}</p>
            <p className="flex items-center gap-1 text-[11px] text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />Signed in as admin</p>
          </div>
        </div>
        {([
          ['OVERVIEW', [['dashboard', 'Dashboard'], ['analytics', 'Analytics'], ['activity', 'Live activity'], ['visitors', 'Visitors']]],
          ['INBOX', [['likes', 'Likes'], ['messages', 'Messages']]],
          ['CONTENT', [['projects', 'Projects'], ['services', 'Services'], ['pricing', 'Pricing']]],
          ['SYSTEM', [['chatbot', 'AI Chatbot'], ['seo', 'SEO'], ['health', 'Site health'], ['security', 'Login & security'], ['website', 'View website']]],
        ] as const).map(([label, items]) => (
          <div key={label} className="mt-5">
            <p className="px-2 text-[10px] tracking-[0.16em] text-white/35">{label}</p>
            {items.map(([id, name]) => (
              <button key={id} onClick={() => setSection(id)} className={`mt-1 block w-full rounded-full px-3 py-1.5 text-left text-sm ${section === id ? 'bg-gradient-to-r from-cyan-400/25 to-violet-500/25 text-white shadow-[0_0_18px_rgba(80,190,255,0.25)]' : 'text-white/60 hover:bg-white/5'}`}>{name}</button>
            ))}
          </div>
        ))}
        <button className="mt-4 w-full rounded-full px-3 py-1.5 text-left text-sm text-rose-200 hover:bg-white/5" onClick={() => { window.location.assign('/login'); }}>Log out</button>
      </aside>
      <div className="no-scrollbar min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <p className="text-xs uppercase tracking-[0.16em] text-cyan-100/60">SwiftSite Creative Lab</p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">Admin Dashboard</h1>
        <nav className="no-scrollbar mt-4 flex gap-2 overflow-x-auto md:hidden [&::-webkit-scrollbar]:hidden">
          {([
            ['overview', 'Overview'],
            ['api', 'API Management'],
            ['brand', 'Logo & Branding'],
            ['users', 'User Management'],
            ['plans', 'Subscriptions'],
            ['payments', 'Payments'],
            ['analytics', 'Analytics'],
            ['website', 'Website'],
            ['settings', 'Settings'],
          ] as const).map(([id, label]) => (
            <button key={id} onClick={() => setSection(id)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${section === id ? 'bg-white text-black' : 'bg-white/5 text-white/70'}`}>{label}</button>
          ))}
        </nav>
        {section === 'dashboard' && (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Visitors today" value={metrics?.dau ?? 0} />
            <Tile label="Page views today" value={metrics?.sessionsEnded ?? 0} />
            <Tile label="Likes this week" value={0} />
            <Tile label="Unread messages" value={data?.tickets?.filter((t) => t.status !== 'closed').length ?? 0} />
          </div>
        )}
        {section === 'dashboard' && <p className="mt-3 text-xs text-white/40">{metrics?.note || 'Counts are measured events only. Likes are 0 because none are stored. Locations are not collected.'}</p>}
        {section === 'chatbot' && <ChatbotPanel />}
        {section === 'activity' && <p className="mt-6 text-sm text-white/55">{data?.recent?.length ? data.recent.slice(0, 8).map((e) => `${e.event_type} · ${new Date(e.created_at).toLocaleString()}`).join(' · ') : 'No measured activity yet.'}</p>}
        {section === 'visitors' && <p className="mt-6 text-sm text-white/55">Today {metrics?.dau ?? 0} · This week {metrics?.wau ?? 0}. These are signed-in sessions, not estimated city traffic.</p>}
        {section === 'likes' && <p className="mt-6 text-sm text-white/55">No likes are stored. This is not shown as a made-up number.</p>}
        {section === 'messages' && <p className="mt-6 text-sm text-white/55">{data?.tickets?.length ? `${data.tickets.length} support tickets.` : 'No messages yet.'}</p>}
        {loading && <p className="mt-6 text-sm text-white/40">Loading admin data…</p>}
        {error && <p className="mt-6 text-sm text-rose-300">{error}</p>}
        {data && section === 'overview' && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile label="Members" value={data.totals.users} />
              <Tile label="Conversations" value={data.totals.conversations} />
              <Tile label="Events" value={data.totals.events} />
              <Tile label="Tokens" value={data.totals.tokens} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-white/50">
              {Object.entries(data.byPlan).map(([plan, n]) => <span key={plan} className="rounded-full bg-white/5 px-2 py-1 capitalize">{plan}: {n}</span>)}
            </div>
          </>
        )}
        {data && section === 'api' && (
          <section className="mt-6 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
            <h2 className="text-sm text-white">API Management</h2>
            <GeminiPanel initial={data.gemini} />
            <LocalPanel />
          </section>
        )}
        {section === 'brand' && profile && (
          <OwnerSetup
            email={profile.email}
            gemini={data?.gemini}
            passwordReady={Boolean(data?.adminPasswordConfigured)}
            onLogo={async (file) => {
              const base64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
                reader.onerror = () => reject(new Error('Could not read the logo'));
                reader.readAsDataURL(file);
              });
              const headers = await authHeaders();
              const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({ fileName: file.name, fileBase64: base64, contentType: file.type || 'image/png' }),
              });
              const uploaded = await res.json();
              if (!res.ok) throw new Error(uploaded.error || 'Upload failed');
              await api('/api/brand', { method: 'PUT', body: JSON.stringify({ logo_url: uploaded.url }) });
              window.dispatchEvent(new Event('nexora:brand'));
              await refresh();
              push('Logo updated');
            }}
          />
        )}
        {data && section === 'users' && (
            <div className="mt-6 overflow-x-auto rounded-2xl border border-white/8">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-white/35">
                  <tr>
                    <th className="px-3 py-3 font-medium">Member</th>
                    <th className="px-3 py-3 font-medium">Chats</th>
                    <th className="px-3 py-3 font-medium">Tokens</th>
                    <th className="px-3 py-3 font-medium">Plan</th>
                    <th className="px-3 py-3 font-medium">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.user_id} className="border-t border-white/6">
                      <td className="px-3 py-3">
                        <div className="text-white">{u.display_name}</div>
                        <div className="text-xs text-white/35">{u.email}</div>
                      </td>
                      <td className="px-3 py-3 text-white/70">{u.chats}</td>
                      <td className="px-3 py-3 text-white/70">{u.tokens}</td>
                      <td className="px-3 py-3">
                        <select value={u.plan} onChange={(e) => update(u.user_id, { plan: e.target.value })} className="rounded-lg bg-black/30 px-2 py-1 text-xs">
                          <option value="free">free</option>
                          <option value="plus">plus</option>
                          <option value="pro">pro</option>
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <button className="mr-2 text-xs text-white/45" onClick={() => update(u.user_id, { suspended: true })}>Suspend</button>
                        <button className="mr-2 text-xs text-white/45" onClick={() => update(u.user_id, { suspended: false })}>Restore</button>
                        {u.role === 'owner' ? <span className="text-xs text-cyan-200">owner</span> : (
                          <select value={u.role} onChange={(e) => update(u.user_id, { role: e.target.value })} className="rounded-lg bg-black/30 px-2 py-1 text-xs">
                            <option value="user">user</option>
                            <option value="admin">admin</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        )}
        {section === 'analytics' && <AnalyticsPanel />}
        {section === 'website' && <WebsiteEditor />}
        {section === 'payments' && <PaymentsPanel />}
        {section === 'plans' && <PlanEditor />}
        {data && section === 'settings' && (
          <section className="mt-6 rounded-2xl border border-white/8 bg-[#1a1a22] p-4 text-sm leading-6 text-white/60">
            <h2 className="text-white">Settings</h2>
            <p className="mt-2">Owner access is granted only when the signed-in email matches the server ADMIN_EMAIL variable. {data.adminEmailConfigured ? 'That variable is set.' : 'ADMIN_EMAIL is not set, so this console stays closed.'}</p>
            <p>No password is stored in the application code. Reset the owner password from the sign-in page. Supabase Auth emails the link.</p>
            <p>{data.adminPasswordConfigured ? 'ADMIN_PASSWORD is present in the server environment.' : 'ADMIN_PASSWORD is optional and is not set. Do not put a password in source.'}</p>
            <SiteEditor />
          </section>
        )}
        {data && section === 'overview' && (
            <section className="mt-4 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
              <h2 className="text-sm text-white">Support tickets</h2>
              {data.tickets.length === 0 && <p className="mt-2 text-sm text-white/35">No tickets.</p>}
              <ul className="mt-2 space-y-2">
                {data.tickets.map((t) => (
                  <li key={t.id} className="rounded-xl bg-black/20 px-3 py-2">
                    <div className="text-sm text-white">{t.subject}</div>
                    <div className="text-xs text-white/40">{t.email} · {t.status}</div>
                    <p className="mt-1 text-sm text-white/60">{t.body}</p>
                  </li>
                ))}
              </ul>
            </section>
        )}
        <div className="sticky bottom-3 mt-8 flex items-center justify-end">
          <button className="rounded-full bg-emerald-400 px-4 py-2 text-sm font-medium text-black shadow-[0_0_18px_rgba(52,211,153,0.45)]" onClick={() => api('/api/site').then(() => push('Live settings confirmed')).catch(() => push('Could not confirm live settings', 'err'))}>Publish</button>
        </div>
      </div>
    </div>
  );
}

function NexoraConsole({ name }: { name: string }) {
  const { push } = useToast();
  const { site, refresh } = useSite();
  const [instructions, setInstructions] = useState('You are NEXORA AI, crafted by Swiftsite Studio. Reply naturally in friendly, fluent Roman Urdu or English. Warm human partner tone.');
  const [voice, setVoice] = useState(() => localStorage.getItem('nexora-voice') || '');
  const [state, setState] = useState<'idle' | 'saving' | 'live' | 'failed'>('idle');
  useEffect(() => {
    api<{ instructions?: string }>('/api/local-ai').then((row) => { if (row.instructions) setInstructions(row.instructions); }).catch(() => {});
  }, []);
  async function savePersona() {
    setState('saving');
    try {
      await api('/api/local-ai', { method: 'PUT', body: JSON.stringify({ instructions }) });
      const confirmed = await api<{ instructions?: string }>('/api/local-ai');
      if ((confirmed.instructions || '') !== instructions) throw new Error('Save failed');
      setState('live');
    } catch {
      setState('failed');
    }
  }
  return (
    <div className="min-h-screen overflow-y-auto bg-[#060b13] text-white">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-cyan-100/60">NEXORA AI Management Console</p>
            <h1 className="font-display text-3xl">Hi, {name}</h1>
          </div>
          <a href="/chat" className="rounded-full border border-white/15 px-3 py-1.5 text-sm">Back to AI Chat</a>
        </div>
        <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
          <h2 className="text-lg">AI Engine</h2>
          <p className="mt-2 text-sm leading-6 text-white/55">Free mode is on and needs no key. A Gemini key cannot be saved in this browser or sent from this page. Chat still answers without one.</p>
          <p className="mt-3 inline-flex rounded-full bg-cyan-300/10 px-3 py-1 text-xs text-cyan-100">Status: Free mode active</p>
        </section>
        <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
          <h2 className="text-lg">AI Personality & Roman Urdu</h2>
          <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} className="mt-3 h-36 w-full rounded-2xl border border-white/10 bg-black/30 p-3 text-sm" />
          <button className="mt-3 h-10 rounded-full bg-white px-4 text-sm text-black" onClick={savePersona}>{state === 'saving' ? 'Saving...' : state === 'live' ? 'Saved' : 'Save Instructions'}</button>
          {state === 'failed' && <p className="mt-2 text-sm text-rose-200">Save failed</p>}
        </section>
        <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
          <h2 className="text-lg">Voice & Audio</h2>
          <label className="mt-3 block text-xs text-white/45">Spoken voice
            <select value={voice} onChange={(e) => { setVoice(e.target.value); localStorage.setItem('nexora-voice', e.target.value); }} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white">
              <option value="">Natural female default</option>
              <option value="aria">Aria</option>
              <option value="jenny">Jenny</option>
              <option value="google-female">Google Female</option>
            </select>
          </label>
          <label className="mt-4 flex items-center justify-between text-sm">Auto-read replies
            <button type="button" className={`rounded-full px-3 py-1 text-xs ${site.voice_enabled ? 'bg-cyan-300/20 text-cyan-100' : 'bg-white/10'}`} onClick={async () => { await api('/api/site', { method: 'PUT', body: JSON.stringify({ voice_enabled: !site.voice_enabled }) }); await refresh(); push('Voice setting saved'); }}>{site.voice_enabled ? 'On' : 'Off'}</button>
          </label>
        </section>
      </div>
    </div>
  );
}

function ChatbotPanel() {
  const { push } = useToast();
  const { site, refresh } = useSite();
  const [instructions, setInstructions] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'live' | 'failed'>('idle');
  useEffect(() => {
    api<{ instructions?: string }>('/api/local-ai').then((row) => setInstructions(row.instructions || '')).catch(() => {});
  }, []);
  async function savePersona() {
    setState('saving');
    try {
      await api('/api/local-ai', { method: 'PUT', body: JSON.stringify({ instructions }) });
      const confirmed = await api<{ instructions?: string }>('/api/local-ai');
      if (confirmed.instructions !== instructions) throw new Error('Save failed');
      setState('live');
      push('Persona saved');
    } catch {
      setState('failed');
    }
  }
  return (
    <section className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-md">
      <h2 className="text-white">AI Chatbot</h2>
      <p className="mt-1 text-sm text-white/50">Persona is saved in the database. Free mode stays on-platform. A Gemini key is not collected here.</p>
      <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} className="mt-3 h-32 w-full rounded-2xl border border-white/10 bg-black/30 p-3 text-sm" placeholder="Roman Urdu tone and behavior" />
      <button className="mt-2 h-10 rounded-full bg-white px-4 text-sm text-black" onClick={savePersona}>{state === 'saving' ? 'Saving...' : state === 'live' ? 'Live for everyone' : 'Save persona'}</button>
      {state === 'failed' && <p className="mt-2 text-sm text-rose-200">Save failed</p>}
      <label className="mt-4 flex items-center justify-between text-sm">Female voice
        <button type="button" className={`rounded-full px-3 py-1 text-xs ${site.voice_enabled ? 'bg-cyan-300/20 text-cyan-100' : 'bg-white/10'}`} onClick={async () => { await api('/api/site', { method: 'PUT', body: JSON.stringify({ voice_enabled: !site.voice_enabled }) }); await refresh(); push('Voice setting saved'); }}>
          {site.voice_enabled ? 'On' : 'Off'}
        </button>
      </label>
    </section>
  );
}

type AiConfig = {
  enabled: boolean;
  model: string;
  daily_global_limit: number;
  per_user_daily_limit: number;
  max_concurrent: number;
  quota_warnings: boolean;
  totalRequests: number;
  dailyRequests: number;
  failedRequests: number;
  failedToday: number;
  configured: boolean;
  status: string;
  models: string[];
};

function GeminiPanel({ initial }: { initial?: { model?: string; configured?: boolean; status?: string } }) {
  const { push } = useToast();
  const [result, setResult] = useState<{ status: string; message?: string; model?: string } | null>(null);
  const [cfg, setCfg] = useState<AiConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'live' | 'failed'>('idle');
  const loaded = useRef(false);
  useEffect(() => {
    api<AiConfig>('/api/ai-config').then((data) => { setCfg(data); loaded.current = true; }).catch((err: Error) => push(err.message, 'err'));
  }, [push]);
  const skipSave = useRef(true);
  useEffect(() => {
    if (!loaded.current || !cfg) return;
    if (skipSave.current) { skipSave.current = false; return; }
    const timer = window.setTimeout(() => { void persist(cfg); }, 400);
    return () => window.clearTimeout(timer);
  }, [cfg?.enabled, cfg?.model, cfg?.daily_global_limit, cfg?.per_user_daily_limit, cfg?.max_concurrent, cfg?.quota_warnings]);
  async function persist(current: AiConfig) {
    setSaveState('saving');
    try {
      const next = await api<AiConfig>('/api/ai-config', { method: 'PUT', body: JSON.stringify({
        enabled: current.enabled,
        model: current.model,
        daily_global_limit: current.daily_global_limit,
        per_user_daily_limit: current.per_user_daily_limit,
        max_concurrent: current.max_concurrent,
        quota_warnings: current.quota_warnings,
      }) });
      const confirmed = await api<AiConfig>('/api/ai-config');
      if (confirmed.model !== next.model || confirmed.enabled !== next.enabled) throw new Error('Save failed');
      setCfg((prev) => prev ? { ...prev, ...confirmed } : confirmed);
      setSaveState('live');
    } catch {
      setSaveState('failed');
    }
  }
  const status = result?.status || (cfg?.configured || initial?.configured ? 'untested' : 'missing');
  const label = status === 'connected' ? 'Connected' : status === 'error' ? 'Error' : status === 'missing' ? 'Missing Key' : 'Not tested';
  async function test() {
    setBusy(true);
    try {
      const data = await api<{ status: string; message?: string; model?: string }>('/api/gemini', { method: 'POST', body: JSON.stringify({ action: 'test' }) });
      setResult(data);
      if (data.status !== 'connected') push(data.message || 'Gemini is not connected', 'err');
    } catch (err) {
      setResult({ status: 'error', message: err instanceof Error ? err.message : 'Gemini test failed' });
      push(err instanceof Error ? err.message : 'Gemini test failed', 'err');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className={`mt-3 rounded-xl px-3 py-2 text-sm ${status === 'connected' ? 'bg-cyan-300/10 text-cyan-100' : status === 'error' ? 'bg-rose-400/10 text-rose-100' : 'bg-amber-300/10 text-amber-100'}`}>
        Gemini · {label}{cfg?.model ? ` · ${result?.model || cfg.model}` : ''}
      </p>
      <p className="mt-2 text-sm leading-6 text-white/55">{result?.message || (status === 'missing' ? 'Missing Key. This app runs on Vercel. Add GEMINI_API_KEY in the Vercel project Environment Variables for Production, then redeploy. It is not stored in the database or the browser. The service stays off until a real test returns Connected.' : 'Run the connection test. Connected is shown only after a real Gemini reply.')}</p>
      <button type="button" disabled={busy} onClick={test} className="mt-3 h-9 rounded-xl bg-white px-3 text-sm text-black disabled:opacity-50">{busy ? 'Testing…' : 'Test Gemini connection'}</button>
      <LiveLine state={saveState} />
      {cfg && (
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
          <label className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-sm">AI service<button type="button" onClick={() => setCfg({ ...cfg, enabled: !cfg.enabled })} className={`rounded-full px-2 py-1 text-xs ${cfg.enabled ? 'bg-cyan-300/20 text-cyan-100' : 'bg-white/10 text-white/50'}`}>{cfg.enabled ? 'Enabled' : 'Disabled'}</button></label>
          <label className="text-xs text-white/45">Default model<select value={cfg.model} onChange={(e) => setCfg({ ...cfg, model: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-2 text-sm text-white">{(cfg.models || [cfg.model]).map((m) => <option key={m}>{m}</option>)}</select></label>
          <Num label="Daily global limit" value={cfg.daily_global_limit} onChange={(n) => setCfg({ ...cfg, daily_global_limit: n })} />
          <Num label="Per-user daily limit" value={cfg.per_user_daily_limit} onChange={(n) => setCfg({ ...cfg, per_user_daily_limit: n })} />
          <Num label="Max concurrent requests" value={cfg.max_concurrent} onChange={(n) => setCfg({ ...cfg, max_concurrent: n })} />
          <label className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-sm">Quota warnings<button type="button" onClick={() => setCfg({ ...cfg, quota_warnings: !cfg.quota_warnings })} className={`rounded-full px-2 py-1 text-xs ${cfg.quota_warnings ? 'bg-cyan-300/20 text-cyan-100' : 'bg-white/10 text-white/50'}`}>{cfg.quota_warnings ? 'On' : 'Off'}</button></label>
          <div className="sm:col-span-2 grid grid-cols-2 gap-2 text-sm text-white/70 sm:grid-cols-4">
            <Stat label="Total requests" value={cfg.totalRequests} />
            <Stat label="Today" value={cfg.dailyRequests} />
            <Stat label="Failed" value={cfg.failedRequests} />
            <Stat label="Failed today" value={cfg.failedToday} />
          </div>
        </form>
      )}
    </>
  );
}

function AnalyticsPanel() {
  const { push } = useToast();
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Record<string, unknown>>('/api/analytics').then(setStats).catch((err: Error) => setError(err.message));
  }, [push]);
  if (error) return <p className="mt-6 text-sm text-rose-300">{error}</p>;
  if (!stats) return <p className="mt-6 text-sm text-white/40">Loading measured analytics…</p>;
  const plans = (stats.plans || {}) as Record<string, number>;
  const devices = (stats.devices || {}) as Record<string, number>;
  return (
    <section className="mt-6 space-y-3">
      <p className="text-sm text-white/50">{String(stats.note || '')}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Users" value={Number(stats.users || 0)} />
        <Stat label="DAU" value={Number(stats.dau || 0)} />
        <Stat label="WAU" value={Number(stats.wau || 0)} />
        <Stat label="MAU" value={Number(stats.mau || 0)} />
        <Stat label="Conversations" value={Number(stats.conversations || 0)} />
        <Stat label="Messages" value={Number(stats.messages || 0)} />
        <Stat label="AI requests" value={Number(stats.aiRequests || 0)} />
        <Stat label="Failed AI" value={Number(stats.failedAi || 0)} />
        <Stat label="New users 30d" value={Number(stats.newRegistrations30d || 0)} />
        <Stat label="Install events" value={Number(stats.installs || 0)} />
        <Stat label="Ended sessions" value={Number(stats.sessionsEnded || 0)} />
        <Stat label="Avg session sec" value={stats.averageSessionSeconds == null ? 0 : Number(stats.averageSessionSeconds)} />
      </div>
      <p className="text-xs text-white/40">Average session length is measured only for sessions that ended. It is not an estimate of open sessions. Total measured seconds: {String(stats.totalSessionSeconds || 0)}.</p>
      <p className="text-sm text-white/70">Plans: {Object.entries(plans).map(([k, v]) => `${k} ${v}`).join(' · ') || 'none'}</p>
      <p className="text-sm text-white/70">Devices: {Object.entries(devices).map(([k, v]) => `${k} ${v}`).join(' · ') || 'no events yet'}</p>
    </section>
  );
}

function WebsiteEditor() {
  const { push } = useToast();
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'live' | 'failed'>('idle');
  const skip = useRef(true);
  useEffect(() => { fetch('/api/website').then((r) => r.json()).then(setForm).catch(() => setState('failed')); }, []);
  useEffect(() => {
    if (!form) return;
    if (skip.current) { skip.current = false; return; }
    const timer = window.setTimeout(async () => {
      setState('saving');
      try {
        const saved = await api<Record<string, string>>('/api/website', { method: 'PUT', body: JSON.stringify(form) });
        const check = await fetch('/api/website', { cache: 'no-store' });
        const confirmed = await check.json();
        if (!check.ok || confirmed.updated_at !== saved.updated_at) throw new Error('Save failed');
        setState('live');
      } catch { setState('failed'); }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form?.creator_name, form?.website_title, form?.about, form?.mission, form?.vision, form?.contact_email, form?.homepage_intro]);
  if (!form) return <p className="mt-6 text-sm text-white/40">Loading website content…</p>;
  const field = (key: string, label: string) => (
    <label className="block text-xs text-white/45">{label}
      <input value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white" />
    </label>
  );
  return (
    <section className="mt-6 space-y-3 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
      <h2 className="text-sm text-white">Official website</h2>
      <LiveLine state={state} />
      {field('creator_name', 'Created by — your display name')}
      {field('website_title', 'Website title')}
      {field('homepage_intro', 'Homepage intro')}
      {field('contact_email', 'Contact email')}
      {field('about', 'About')}
      {field('mission', 'Mission')}
      {field('vision', 'Vision')}
    </section>
  );
}

function PaymentsPanel() {
  const { push } = useToast();
  const [rows, setRows] = useState<Array<{ id: number; email: string; plan_slug: string; amount: number; reference: string; screenshot_url: string; status: string }>>([]);
  const [summary, setSummary] = useState({ verifiedCount: 0, verifiedTotal: 0 });
  const [merchant, setMerchant] = useState({ account_title: '', account_number: '', qr_url: '', instructions: '' });
  function load() {
    api<{ requests: typeof rows; verifiedCount: number; verifiedTotal: number }>('/api/payments?admin=1').then((data) => {
      setRows(data.requests || []);
      setSummary({ verifiedCount: data.verifiedCount || 0, verifiedTotal: data.verifiedTotal || 0 });
    }).catch((err: Error) => push(err.message, 'err'));
    fetch('/api/payments?merchant=1').then((r) => r.json()).then(setMerchant).catch(() => {});
  }
  useEffect(() => { load(); }, []);
  return (
    <section className="mt-6 space-y-4">
      <div className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4 text-sm text-white/70">
        <h2 className="text-white">Easypaisa merchant</h2>
        <p className="mt-1 text-xs text-white/40">Official Easypaisa webhooks are not connected. Approving a request is a manual owner decision, not an automatic payment success.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input value={merchant.account_title} onChange={(e) => setMerchant({ ...merchant, account_title: e.target.value })} placeholder="Account title" className="h-10 rounded-xl border border-white/10 bg-black/30 px-3" />
          <input value={merchant.account_number} onChange={(e) => setMerchant({ ...merchant, account_number: e.target.value })} placeholder="Account number" className="h-10 rounded-xl border border-white/10 bg-black/30 px-3" />
        </div>
        <label className="mt-2 inline-flex h-9 cursor-pointer items-center rounded-xl border border-white/10 px-3 text-xs">Upload QR
          <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const base64 = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] || ''); reader.onerror = () => reject(new Error('read')); reader.readAsDataURL(file); });
            const headers = await authHeaders();
            const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ fileName: file.name, fileBase64: base64, contentType: file.type }) });
            const data = await res.json();
            if (!res.ok) return push(data.error || 'Upload failed', 'err');
            setMerchant({ ...merchant, qr_url: data.url });
          }} />
        </label>
        <button className="ml-2 h-9 rounded-xl bg-white px-3 text-xs text-black" onClick={() => api('/api/payments', { method: 'PUT', body: JSON.stringify({ merchant: true, ...merchant }) }).then(() => push('Merchant details saved')).catch((err: Error) => push(err.message, 'err'))}>Save merchant details</button>
        <p className="mt-3">Verified payments: {summary.verifiedCount} · ${summary.verifiedTotal}</p>
      </div>
      {rows.map((row) => (
        <article key={row.id} className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="text-white">{row.email} · {row.plan_slug} · ${row.amount}</p><p className="text-xs text-white/40">Ref {row.reference} · {row.status}</p></div>
            {row.status === 'pending' && (
              <div className="flex gap-2">
                <button className="rounded-xl bg-white px-3 py-1 text-xs text-black" onClick={() => api('/api/payments', { method: 'PUT', body: JSON.stringify({ id: row.id, status: 'approved' }) }).then(() => { push('Approved after review'); load(); }).catch((err: Error) => push(err.message, 'err'))}>Approve</button>
                <button className="rounded-xl border border-white/10 px-3 py-1 text-xs" onClick={() => api('/api/payments', { method: 'PUT', body: JSON.stringify({ id: row.id, status: 'rejected' }) }).then(() => { push('Rejected. Payment was not marked successful.'); load(); }).catch((err: Error) => push(err.message, 'err'))}>Reject</button>
              </div>
            )}
          </div>
          {row.screenshot_url && <a href={row.screenshot_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-cyan-200">View screenshot</a>}
        </article>
      ))}
      {rows.length === 0 && <p className="text-sm text-white/40">No payment requests yet.</p>}
    </section>
  );
}

function PlanEditor() {
  const { push } = useToast();
  const [plans, setPlans] = useState<Array<{ slug: string; name: string; price_monthly: number; daily_limit?: number; duration_days?: number; enabled?: boolean; features?: string[] }>>([]);
  useEffect(() => { fetch('/api/plans?public=1').then((r) => r.json()).then((d) => setPlans(d.plans || [])).catch((err: Error) => push(err.message, 'err')); }, [push]);
  return (
    <section className="mt-6 space-y-3">
      {plans.map((plan) => (
        <form key={plan.slug} className="grid gap-2 rounded-2xl border border-white/8 bg-[#1a1a22] p-4 sm:grid-cols-4" onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          api('/api/plans', { method: 'PUT', body: JSON.stringify({
            slug: plan.slug,
            name: fd.get('name'),
            price_monthly: fd.get('price'),
            daily_limit: fd.get('limit'),
            duration_days: fd.get('days'),
            enabled: fd.get('enabled') === 'on',
            features: String(fd.get('features') || '').split('\n').map((line) => line.trim()).filter(Boolean),
          }) }).then(() => push(`${plan.slug} saved`)).catch((err: Error) => push(err.message, 'err'));
        }}>
          <input name="name" defaultValue={plan.name} className="h-10 rounded-xl border border-white/10 bg-black/30 px-3 text-sm" />
          <input name="price" type="number" defaultValue={plan.price_monthly} className="h-10 rounded-xl border border-white/10 bg-black/30 px-3 text-sm" />
          <input name="limit" type="number" defaultValue={plan.daily_limit || 40} className="h-10 rounded-xl border border-white/10 bg-black/30 px-3 text-sm" />
          <input name="days" type="number" defaultValue={plan.duration_days || 0} className="h-10 rounded-xl border border-white/10 bg-black/30 px-3 text-sm" />
          <textarea name="features" defaultValue={(plan.features || []).join('\n')} className="h-20 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm sm:col-span-3" />
          <label className="flex items-center gap-2 text-xs text-white/60"><input name="enabled" type="checkbox" defaultChecked={plan.enabled !== false} /> Enabled</label>
          <button className="h-10 rounded-xl bg-white text-sm text-black sm:col-span-4">Save {plan.slug}</button>
        </form>
      ))}
    </section>
  );
}

function SiteEditor() {
  const { refresh } = useSite();
  const [form, setForm] = useState<SiteSettings | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'live' | 'failed'>('idle');
  const skip = useRef(true);
  useEffect(() => {
    fetch('/api/site').then((r) => r.json()).then((data) => { setForm(data); }).catch(() => setState('failed'));
  }, []);
  useEffect(() => {
    if (!form) return;
    if (skip.current) { skip.current = false; return; }
    const timer = window.setTimeout(async () => {
      setState('saving');
      try {
        const res = await api<SiteSettings>('/api/site', { method: 'PUT', body: JSON.stringify(form) });
        const check = await fetch('/api/site', { cache: 'no-store' });
        const confirmed = await check.json() as SiteSettings;
        if (!check.ok || confirmed.updated_at !== res.updated_at) throw new Error('Save failed');
        setState('live');
        refresh();
      } catch {
        setState('failed');
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [form?.app_name, form?.welcome_line, form?.welcome_sub, form?.accent, form?.voice_enabled, form?.uploads_enabled, form?.cards_enabled, form?.suggestions]);
  if (!form) return <p className="mt-4 text-sm text-white/40">Loading live settings…</p>;
  return (
    <div className="mt-4 space-y-3">
      <LiveLine state={state} />
      <label className="block text-xs text-white/45">App name<input value={form.app_name} onChange={(e) => setForm({ ...form, app_name: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white" /></label>
      <label className="block text-xs text-white/45">Welcome message<input value={form.welcome_line} onChange={(e) => setForm({ ...form, welcome_line: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white" /></label>
      <label className="block text-xs text-white/45">Subtitle<textarea value={form.welcome_sub} onChange={(e) => setForm({ ...form, welcome_sub: e.target.value })} className="mt-1 h-20 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" /></label>
      <label className="block text-xs text-white/45">Accent
        <select value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-2 text-sm text-white">
          <option value="cyan">Cyan</option>
          <option value="violet">Violet</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2 text-xs">
        <Toggle on={form.voice_enabled} label="Voice" set={(v) => setForm({ ...form, voice_enabled: v })} />
        <Toggle on={form.uploads_enabled} label="Uploads" set={(v) => setForm({ ...form, uploads_enabled: v })} />
        <Toggle on={form.cards_enabled} label="Suggestions" set={(v) => setForm({ ...form, cards_enabled: v })} />
      </div>
      {(form.suggestions || []).map((item, i) => (
        <label key={i} className="block text-xs text-white/45">Suggestion {i + 1}
          <input value={item.title} onChange={(e) => {
            const suggestions = form.suggestions.map((row, idx) => idx === i ? { ...row, title: e.target.value } : row);
            setForm({ ...form, suggestions });
          }} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white" />
        </label>
      ))}
    </div>
  );
}

function Toggle({ on, label, set }: { on: boolean; label: string; set: (v: boolean) => void }) {
  return <button type="button" onClick={() => set(!on)} className={`rounded-full px-3 py-1 ${on ? 'bg-cyan-300/15 text-cyan-100' : 'bg-white/10 text-white/45'}`}>{label}</button>;
}

function LocalPanel() {
  const { push } = useToast();
  const [cfg, setCfg] = useState<{ enabled: boolean; model_id: string; instructions: string; models: string[]; totalSessions: number; sessionsToday: number; failed: number; vllm: boolean } | null>(null);
  const [browser, setBrowser] = useState('Checking this browser…');
  const [state, setState] = useState<'idle' | 'saving' | 'live' | 'failed'>('idle');
  const skip = useRef(true);
  useEffect(() => {
    api<NonNullable<typeof cfg>>('/api/local-ai').then(setCfg).catch((err: Error) => push(err.message, 'err'));
    import('../lib/webllm').then((mod) => mod.checkWebGPU()).then((result) => setBrowser(result.message));
  }, [push]);
  useEffect(() => {
    if (!cfg) return;
    if (skip.current) { skip.current = false; return; }
    const timer = window.setTimeout(async () => {
      setState('saving');
      try {
        const saved = await api<typeof cfg & { updated_at: string }>('/api/local-ai', { method: 'PUT', body: JSON.stringify(cfg) });
        const check = await api<typeof cfg & { updated_at?: string }>('/api/local-ai');
        if (check.model_id !== saved.model_id) throw new Error('Save failed');
        setState('live');
      } catch {
        setState('failed');
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [cfg?.enabled, cfg?.model_id, cfg?.instructions]);
  if (!cfg) return <p className="mt-4 text-sm text-white/40">Loading local engine…</p>;
  return (
    <div className="mt-6 border-t border-white/8 pt-4">
      <h3 className="text-sm text-white">Local AI engine</h3>
      <p className="mt-1 text-xs leading-5 text-white/45">WebLLM runs an open model in the browser. No Gemini or OpenAI key is used. This status is for the browser you have open, not every device.</p>
      <p className="mt-2 text-xs text-white/70">{browser}</p>
      <LiveLine state={state} />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-sm">Local AI<button type="button" onClick={() => setCfg({ ...cfg, enabled: !cfg.enabled })} className={`rounded-full px-2 py-1 text-xs ${cfg.enabled ? 'bg-cyan-300/20 text-cyan-100' : 'bg-white/10 text-white/50'}`}>{cfg.enabled ? 'Enabled' : 'Disabled'}</button></label>
        <label className="text-xs text-white/45">Model<select value={cfg.model_id} onChange={(e) => setCfg({ ...cfg, model_id: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-2 text-sm text-white">{cfg.models.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="text-xs text-white/45 sm:col-span-2">Global instructions<textarea value={cfg.instructions} onChange={(e) => setCfg({ ...cfg, instructions: e.target.value })} className="mt-1 h-24 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white" /></label>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <Stat label="Sessions" value={cfg.totalSessions} />
        <Stat label="Today" value={cfg.sessionsToday} />
        <Stat label="Errors" value={cfg.failed} />
      </div>
      <p className="mt-2 text-xs text-white/40">Optional vLLM GPU backend is not activated. No fake endpoint is called.</p>
    </div>
  );
}

function LiveLine({ state }: { state: 'idle' | 'saving' | 'live' | 'failed' }) {
  const { connected, offline, refresh } = useSite();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className={connected && !offline ? 'text-cyan-200' : 'text-rose-200'}>{offline ? 'Offline' : connected ? 'Connection OK' : 'Reconnecting'}</span>
      {state === 'saving' && <span className="text-white/60">Saving...</span>}
      {state === 'live' && <span className="text-cyan-100">✓ Live for everyone</span>}
      {state === 'failed' && <span className="text-rose-200">Save failed</span>}
      <button type="button" className="text-white/45 underline" onClick={() => { refresh(); }}>Refresh</button>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return <label className="text-xs text-white/45">{label}<input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-2 text-sm text-white" /></label>;
}
function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl bg-black/20 px-3 py-2"><div className="text-[11px] uppercase tracking-wider text-white/35">{label}</div><div className="text-white">{value}</div></div>;
}

function OwnerSetup({ email, gemini, passwordReady, onLogo }: { email: string | null; gemini?: { configured?: boolean }; passwordReady: boolean; onLogo: (file: File) => Promise<void> }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <section className="mt-5 rounded-2xl border border-cyan-300/20 bg-cyan-300/5 p-4">
      <p className="text-sm text-white">Owner · {email}</p>
      <p className="mt-1 text-sm text-white/55">This account is the owner. Logo and API setup are still open until you add them here.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <h2 className="text-sm text-white">Logo</h2>
          <p className="mt-1 text-xs leading-5 text-white/45">Upload a square image. It replaces the mark across the app.</p>
          <label className="mt-3 inline-flex h-9 cursor-pointer items-center rounded-xl bg-white px-3 text-sm text-black">
            {busy ? 'Uploading…' : 'Add logo'}
            <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > 3.5 * 1024 * 1024) { push('Logo must be under 3.5 MB', 'err'); return; }
              setBusy(true);
              onLogo(file).catch((err: Error) => push(err.message, 'err')).finally(() => setBusy(false));
            }} />
          </label>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <h2 className="text-sm text-white">API</h2>
          <p className="mt-1 text-xs leading-5 text-white/45">
            {gemini?.configured ? 'A Gemini key is present on the server. Confirm it with Test Gemini connection. Status is not marked connected until that test succeeds.' : 'Missing Key. Set GEMINI_API_KEY in the server environment. Do not paste it here.'}
          </p>
          <p className="mt-2 text-xs leading-5 text-white/40">
            {passwordReady ? 'ADMIN_PASSWORD is set in the server environment.' : 'ADMIN_PASSWORD is not set. The owner password stays in Supabase Auth, not in the source.'}
          </p>
        </div>
      </div>
    </section>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
      <div className="text-[11px] uppercase tracking-[0.14em] text-white/35">{label}</div>
      <div className="mt-1 font-display text-2xl">{value.toLocaleString()}</div>
    </div>
  );
}

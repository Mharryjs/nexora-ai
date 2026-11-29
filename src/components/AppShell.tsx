import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, ChevronDown, CircleHelp, Folder, Home, LayoutGrid, Library, LogOut, Menu, MessageSquare,
  PanelLeft, Plus, Search, Settings, Share2, Shield, UserPlus, X, CreditCard, BarChart3,
} from 'lucide-react';
import { Mark, Wordmark } from './Logo';
import { WorkspaceProvider, useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api, cn, timeAgo } from '../lib/api';
import * as dataStore from '../lib/dataStore';
import * as localSearch from '../lib/localStore';
import supabase from '../lib/supabase';

function NavItem({ to, icon: Icon, label, collapsed, end, onClick }: {
  to: string; icon: typeof Home; label: string; collapsed: boolean; end?: boolean; onClick?: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={({ isActive }) => cn(
        'flex items-center gap-2.5 rounded-xl px-2.5 py-[9px] text-[13.5px] text-[#c8c8d2] transition hover:bg-white/[0.045]',
        isActive && 'bg-gradient-to-r from-cyan-400/20 to-violet-500/20 text-white shadow-[0_0_24px_rgba(80,190,255,0.18)]',
        collapsed && 'md:justify-center md:px-0',
      )}
    >
      <Icon size={16} strokeWidth={1.75} className="shrink-0 text-white/70" />
      <span className={cn(collapsed && 'md:hidden')}>{label}</span>
    </NavLink>
  );
}

function Shell() {
  const { profile, conversations, folders, notices, loading, error, refresh, markNoticesRead } = useWorkspace();
  const { user } = useAuth();
  const authed = Boolean(user);
  const { push } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('nexora-sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [menu, setMenu] = useState<null | 'account' | 'bell' | 'invite' | 'search' | 'side-account'>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ conversations: { id: number; title: string }[]; messages: { id: number; conversation_id: number; content: string }[]; library: { id: number; title: string }[] } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const conversationId = location.pathname.match(/^\/c\/(\d+)/)?.[1];

  useEffect(() => { setMobileOpen(false); setMenu(null); }, [location.pathname]);
  useEffect(() => {
    const sessionId = sessionStorage.getItem('nx-session') || crypto.randomUUID();
    sessionStorage.setItem('nx-session', sessionId);
    const started = Date.now();
    let ended = false;
    const send = (event_type: string, duration_seconds?: number) => api('/api/analytics', { method: 'POST', body: JSON.stringify({ event_type, session_id: sessionId, duration_seconds }) }).catch(() => {});
    send('session_start');
    if (window.matchMedia('(display-mode: standalone)').matches) send('install');
    const beat = window.setInterval(() => send('heartbeat'), 60000);
    const finish = () => {
      if (ended) return;
      ended = true;
      send('session_end', Math.round((Date.now() - started) / 1000));
    };
    const onHide = () => { if (document.hidden) window.setTimeout(() => { if (document.hidden) finish(); }, 300000); };
    document.addEventListener('visibilitychange', onHide);
    return () => { window.clearInterval(beat); document.removeEventListener('visibilitychange', onHide); };
  }, []);
  useEffect(() => { localStorage.setItem('nexora-sidebar', collapsed ? '1' : '0'); }, [collapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMenu('search');
        setTimeout(() => searchRef.current?.focus(), 30);
      }
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (menu !== 'search') return;
    const q = query.trim();
    if (!q) { setHits(null); return; }
    const t = window.setTimeout(() => {
      if (!authed) {
        localSearch.searchLocal(q)
          .then((localHits) => setHits({ ...localHits, library: [] }))
          .catch(() => setHits(null));
        return;
      }
      api<NonNullable<typeof hits>>(`/api/search?q=${encodeURIComponent(q)}`).then(setHits).catch(() => setHits(null));
    }, 220);
    return () => window.clearTimeout(t);
  }, [query, menu, authed]);

  const unread = notices.filter((n) => !n.read).length;
  const recent = useMemo(() => conversations.filter((c) => !c.archived).slice(0, 18), [conversations]);

  async function share() {
    if (!authed) {
      push('Sign in to share conversations.', 'info');
      return;
    }
    if (!conversationId) {
      push('Start a conversation before sharing it.', 'info');
      return;
    }
    try {
      const data = await api<{ path: string }>('/api/share', { method: 'POST', body: JSON.stringify({ conversationId: Number(conversationId) }) });
      await navigator.clipboard.writeText(`${window.location.origin}${data.path}`);
      push('Share link copied');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not share', 'err');
    }
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteBusy(true);
    try {
      const data = await api<{ path: string }>('/api/invites', { method: 'POST', body: JSON.stringify({ email: inviteEmail }) });
      await navigator.clipboard.writeText(`${window.location.origin}${data.path}`);
      push('Invite link copied. Email delivery is not connected, so share the link directly.');
      setInviteEmail('');
      setMenu(null);
      refresh().catch(() => {});
    } catch (err) {
      push(err instanceof Error ? err.message : 'Invite failed', 'err');
    } finally {
      setInviteBusy(false);
    }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    navigate('/login');
  }

  function newChat() {
    if (location.pathname === '/chat') {
      window.dispatchEvent(new Event('nexora:focus'));
      return;
    }
    navigate('/chat');
  }

  const accountLinks = (
    <div className="p-1">
      <div className="px-2.5 py-2">
        <div className="text-sm text-white">{profile?.display_name || (authed ? 'Member' : 'Guest')}</div>
        <div className="truncate text-xs text-white/40">{profile?.email || (authed ? '' : 'Local mode — history stays in this browser')}</div>
      </div>
      {!authed && (
        <MenuLink to="/login" icon={UserPlus} label="Sign in" onClick={() => setMenu(null)} />
      )}
      <MenuLink to="/profile" icon={UserPlus} label="Profile" onClick={() => setMenu(null)} />
      <MenuLink to="/dashboard" icon={BarChart3} label="Dashboard" onClick={() => setMenu(null)} />
      <MenuLink to="/plans" icon={CreditCard} label="Plans" onClick={() => setMenu(null)} />
      <MenuLink to="/settings" icon={Settings} label="Settings" onClick={() => setMenu(null)} />
      <button className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-white/80 hover:bg-white/[0.05]" onClick={() => { setMenu(null); setAboutOpen(true); }}>
        <CircleHelp size={15} /> About NEXORA & Creator
      </button>
      {(profile?.email || '').toLowerCase() === 'sswiftsite@gmail.com' && <MenuLink to="/admin" icon={Shield} label="Admin Dashboard" onClick={() => setMenu(null)} />}
      {authed && (
        <button className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-rose-200 hover:bg-white/[0.05]" onClick={signOut}>
          <LogOut size={15} /> Sign out
        </button>
      )}
    </div>
  );

  return (
    <div className="relative h-app flex overflow-hidden bg-[#07090e] text-white">
      <div className="pointer-events-none absolute -left-20 top-0 h-64 w-64 rounded-full bg-cyan-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-fuchsia-500/15 blur-3xl" />
      {mobileOpen && <button className="fixed inset-0 z-40 bg-black/55 md:hidden" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 flex h-full w-[252px] flex-col overflow-hidden border-r border-white/[0.06] bg-[#0a0e15] transition-[width,transform] duration-200 md:static md:translate-x-0',
        collapsed ? 'md:w-[72px]' : 'md:w-[252px]',
        mobileOpen ? 'translate-x-0' : '-translate-x-full',
      )}>
        <div className={cn('flex h-14 items-center gap-2.5 px-3.5', collapsed && 'md:justify-center md:px-2')}>
          <Mark size={32} />
          <span className={cn(collapsed && 'md:hidden')}><Wordmark /></span>
          <button className={cn('ml-auto grid h-8 w-8 place-items-center rounded-lg text-white/45 hover:bg-white/[0.05] hover:text-white', collapsed && 'md:hidden')} onClick={() => setCollapsed(true)} aria-label="Collapse sidebar">
            <PanelLeft size={16} />
          </button>
          {collapsed && (
            <button className="absolute left-[76px] top-4 hidden h-8 w-8 place-items-center rounded-lg border border-white/10 bg-[#15151b] text-white/60 md:grid" onClick={() => setCollapsed(false)} aria-label="Expand sidebar">
              <PanelLeft size={14} />
            </button>
          )}
        </div>
        <nav className="shrink-0 space-y-0.5 px-2">
          <NavItem to="/chat" end icon={Home} label="Home" collapsed={collapsed} onClick={() => setMobileOpen(false)} />
          {authed && (
            <>
              <NavItem to="/search" icon={Search} label="Search" collapsed={collapsed} onClick={() => setMobileOpen(false)} />
              <NavItem to="/integrations" icon={LayoutGrid} label="Integrations" collapsed={collapsed} onClick={() => setMobileOpen(false)} />
              <NavItem to="/library" icon={Library} label="Library" collapsed={collapsed} onClick={() => setMobileOpen(false)} />
              <button
            className={cn('flex w-full items-center gap-2.5 rounded-xl px-2.5 py-[9px] text-[13.5px] text-[#c8c8d2] hover:bg-white/[0.045]', location.pathname.startsWith('/folders') && 'bg-white/[0.06] text-white', collapsed && 'md:justify-center')}
            onClick={() => { setFoldersOpen((v) => !v); navigate('/folders'); }}
          >
            <Folder size={16} strokeWidth={1.75} className="shrink-0 text-white/70" />
            <span className={cn('flex-1 text-left', collapsed && 'md:hidden')}>Folders</span>
            <ChevronDown size={14} className={cn('text-white/35 transition', foldersOpen && 'rotate-180', collapsed && 'md:hidden')} />
          </button>
            </>
          )}
          {foldersOpen && !collapsed && (
            <div className="ml-4 space-y-0.5 border-l border-white/[0.06] pl-2">
              {folders.length === 0 && <p className="px-2 py-1 text-xs text-white/30">No folders yet</p>}
              {folders.map((f) => (
                <NavLink key={f.id} to={`/folders/${f.id}`} className={({ isActive }) => cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-white/55 hover:text-white', isActive && 'text-white')}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: f.color || '#7aa6ff' }} />
                  <span className="truncate">{f.name}</span>
                </NavLink>
              ))}
            </div>
          )}
        </nav>
        <div className={cn('mt-4 flex min-h-0 flex-1 flex-col', collapsed && 'md:hidden')}>
        <div className="shrink-0 px-4 pb-1 text-[11px] uppercase tracking-[0.14em] text-white/32">Recent Chats</div>
        <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {loading && <div className="space-y-2 px-2 py-2">{[0, 1, 2].map((i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-white/[0.04]" />)}</div>}
          {!loading && recent.length === 0 && <p className="px-2.5 py-2 text-[12.5px] leading-5 text-white/32">Your conversations will live here.</p>}
          {error && <p className="px-2.5 py-2 text-xs text-rose-300">{error}</p>}
          {recent.map((c) => (
            <div key={c.id} className="group flex items-center rounded-xl hover:bg-white/[0.04]">
              <NavLink to={`/c/${c.id}`} className={({ isActive }) => cn('flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] text-white/55 hover:text-white', isActive && 'text-white')}>
                <MessageSquare size={14} className="shrink-0 text-white/35" />
                <span className="min-w-0 flex-1 truncate">{c.title || 'New chat'}</span>
                <span className="hidden text-[10px] text-white/25 group-hover:inline">{timeAgo(c.updated_at)}</span>
              </NavLink>
              <button
                className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/35 hover:bg-white/10 hover:text-rose-200 md:opacity-0 md:group-hover:opacity-100"
                aria-label={`Delete ${c.title}`}
                onClick={async (e) => {
                  e.preventDefault();
                  try {
                    await dataStore.deleteConversation(c.id);
                    if (conversationId === String(c.id)) navigate('/chat');
                    push('Conversation deleted');
                    await refresh();
                  } catch (err) {
                    push(err instanceof Error ? err.message : 'Could not delete', 'err');
                  }
                }}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
        </div>
        <div className="relative z-10 shrink-0 space-y-2 border-t border-white/[0.06] bg-[#0a0e15] px-2 py-3">
        <StudioBadge compact={collapsed} />
          <NavItem to="/help" icon={CircleHelp} label="Help" collapsed={collapsed} />
          {!authed ? (
            <button
              className={cn('flex w-full items-center gap-2.5 rounded-xl border border-[#00f2fe]/25 bg-[#00f2fe]/[0.06] px-2.5 py-2 text-left text-[13.5px] text-[#00f2fe] hover:bg-[#00f2fe]/10', collapsed && 'md:justify-center md:px-0')}
              onClick={() => navigate('/login')}
            >
              <UserPlus size={16} strokeWidth={1.75} className="shrink-0" />
              <span className={cn(collapsed && 'md:hidden')}>Sign in</span>
            </button>
          ) : (
          <>
          <NavItem to="/settings" icon={Settings} label="Settings" collapsed={collapsed} />
          <div className="relative">
            <button className={cn('flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-white/[0.04]', collapsed && 'md:justify-center')} onClick={() => setMenu(menu === 'side-account' ? null : 'side-account')}>
              <Avatar profile={profile} />
              <span className={cn('min-w-0 flex-1', collapsed && 'md:hidden')}>
                <span className="block truncate text-[13px] text-white">{profile?.display_name || 'Member'}</span>
                <span className="block truncate text-[11px] text-white/38">{profile?.email}</span>
              </span>
              <ChevronDown size={14} className={cn('text-white/35', collapsed && 'md:hidden')} />
            </button>
            {menu === 'side-account' && (
              <div className="absolute bottom-14 left-0 z-30 w-[230px] rounded-2xl border border-white/10 bg-[#11161f] shadow-2xl">{accountLinks}</div>
            )}
          </div>
          </>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1.5 px-3 sm:px-4">
          <button className="grid h-9 w-9 place-items-center rounded-full text-white/75 hover:bg-white/[0.05] md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <button onClick={newChat} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[13px] text-white/85 hover:bg-white/[0.06] sm:px-3">
              <Plus size={14} />
              <span className="hidden sm:inline">New Chat</span>
            </button>
            <button onClick={share} className="grid h-9 w-9 place-items-center rounded-full text-white/65 hover:bg-white/[0.05] hover:text-white" aria-label="Share">
              <Share2 size={16} />
            </button>
            {authed && (
            <div className="relative">
              <button className="relative grid h-9 w-9 place-items-center rounded-full text-white/65 hover:bg-white/[0.05] hover:text-white" aria-label="Notifications" onClick={() => setMenu(menu === 'bell' ? null : 'bell')}>
                <Bell size={16} />
                {unread > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-cyan-300" />}
              </button>
              {menu === 'bell' && (
                <div className="absolute right-0 top-11 z-40 w-[min(92vw,320px)] rounded-2xl border border-white/10 bg-[#11161f] p-2 shadow-2xl">
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-sm text-white">Notifications</span>
                    <button className="text-xs text-cyan-200/80" onClick={async () => {
                      try {
                        await api('/api/notifications', { method: 'PUT', body: JSON.stringify({ all: true }) });
                      } catch { /* offline — local state still clears */ }
                      markNoticesRead();
                    }}>Mark read</button>
                  </div>
                  {notices.length === 0 && <p className="px-2 py-6 text-center text-sm text-white/35">You are caught up.</p>}
                  <div className="max-h-80 overflow-y-auto">
                    {notices.map((n) => (
                      <button key={n.id} className="block w-full rounded-xl px-2 py-2 text-left hover:bg-white/[0.04]" onClick={() => { if (n.href) navigate(n.href); setMenu(null); }}>
                        <div className="flex items-center gap-2">
                          {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />}
                          <span className="text-sm text-white">{n.title}</span>
                        </div>
                        {n.body && <p className="mt-0.5 text-xs leading-5 text-white/40">{n.body}</p>}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}
            {authed && (
              <button onClick={() => setMenu('invite')} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[13px] text-white/85 hover:bg-white/[0.06] sm:px-3">
                <UserPlus size={14} />
                <span className="hidden sm:inline">Invite</span>
              </button>
            )}
            <div className="relative">
              <button className="inline-flex items-center gap-1 rounded-full py-1 pl-1 pr-1.5 hover:bg-white/[0.05]" onClick={() => setMenu(menu === 'account' ? null : 'account')} aria-label="Account">
                <Avatar profile={profile} />
                <ChevronDown size={14} className="text-white/45" />
              </button>
              {menu === 'account' && (
                <div className="absolute right-0 top-12 z-40 w-56 rounded-2xl border border-white/10 bg-[#11161f] shadow-2xl">{accountLinks}</div>
              )}
            </div>
          </div>
        </header>
        <div className="min-h-0 flex-1">
          <Outlet />
        </div>
        {aboutOpen && <AboutStudio onClose={() => setAboutOpen(false)} />}
      </div>

      {menu === 'invite' && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/55 px-4" onClick={() => setMenu(null)}>
          <form className="w-full max-w-md rounded-3xl border border-white/10 bg-[#17171e] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} onSubmit={sendInvite}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg">Invite to NEXORA</h2>
                <p className="mt-1 text-sm text-white/45">Creates a personal invite link. Email sending is not available in this deployment.</p>
              </div>
              <button type="button" onClick={() => setMenu(null)} className="text-white/40 hover:text-white" aria-label="Close"><X size={16} /></button>
            </div>
            <label className="mt-4 block text-xs text-white/45">Email</label>
            <input value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} type="email" required placeholder="name@studio.com" className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm outline-none focus:border-white/25" />
            <button disabled={inviteBusy} className="mt-4 h-10 w-full rounded-xl bg-white text-sm font-medium text-black disabled:opacity-50">{inviteBusy ? 'Creating…' : 'Copy invite link'}</button>
          </form>
        </div>
      )}

      {menu === 'search' && (
        <div className="fixed inset-0 z-[60] bg-black/55 px-4 pt-[12vh]" onClick={() => setMenu(null)}>
          <div className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#17171e] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-white/8 px-3">
              <Search size={16} className="text-white/40" />
              <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats and library" className="h-12 flex-1 bg-transparent text-sm outline-none" />
              <button onClick={() => setMenu(null)} className="text-xs text-white/35">Esc</button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {!query.trim() && <p className="px-2 py-6 text-center text-sm text-white/35">Search titles, messages, and saved notes.</p>}
              {hits && !hits.conversations.length && !hits.messages.length && !hits.library.length && <p className="px-2 py-6 text-center text-sm text-white/35">No matches.</p>}
              {hits?.conversations.map((c) => (
                <button key={`c-${c.id}`} className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-white/[0.05]" onClick={() => { navigate(`/c/${c.id}`); setMenu(null); }}>{c.title}</button>
              ))}
              {hits?.messages.map((m) => (
                <button key={`m-${m.id}`} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/[0.05]" onClick={() => { navigate(`/c/${m.conversation_id}`); setMenu(null); }}>
                  <span className="block text-xs text-white/35">Message</span>
                  <span className="line-clamp-2 text-sm text-white/80">{m.content}</span>
                </button>
              ))}
              {hits?.library.map((item) => (
                <button key={`l-${item.id}`} className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-white/[0.05]" onClick={() => { navigate('/library'); setMenu(null); }}>{item.title}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({ to, icon: Icon, label, onClick }: { to: string; icon: typeof Home; label: string; onClick: () => void }) {
  return (
    <NavLink to={to} onClick={onClick} className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-white/80 hover:bg-white/[0.05]">
      <Icon size={15} /> {label}
    </NavLink>
  );
}

function StudioBadge({ compact }: { compact?: boolean }) {
  return (
    <p className={cn('flex items-center gap-2 px-3 pb-1 text-[11px] tracking-[0.04em] text-white/38', compact && 'md:justify-center md:px-1')} title="Crafted by Swiftsite Studio">
      <span className="studio-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[#00f2fe]" />
      <span className={cn(compact && 'md:hidden')}>Crafted by Swiftsite Studio</span>
    </p>
  );
}

function AboutStudio({ onClose }: { onClose: () => void }) {
  const [creator, setCreator] = useState('Not set yet');
  const [email, setEmail] = useState('');
  useEffect(() => {
    fetch('/api/website').then((r) => r.json()).then((data) => {
      if (data?.creator_name) setCreator(data.creator_name);
      if (data?.contact_email) setEmail(data.contact_email);
    }).catch(() => {});
  }, []);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/55 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#16161d]/90 p-6 shadow-2xl backdrop-blur-xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-[11px] uppercase tracking-[0.16em] text-white/35">Version 1.0</p>
        <h2 className="mt-2 font-display text-2xl tracking-tight">About NEXORA & Creator</h2>
        <p className="mt-3 text-sm leading-6 text-white/60">NEXORA is a private workspace for thinking out loud — drafts, plans, and the messy middle of a problem. It was shaped as a studio piece, not a generic chat template.</p>
        <p className="mt-4 text-sm text-white/80">Created by <span className="text-white">{creator}</span></p>
        <p className="mt-1 text-sm text-white/50">Studio · Swiftsite Studio</p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-100">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(103,232,249,0.9)]" />
          Official contact {email ? `· ${email}` : '· set in Admin'}
        </div>
        <button className="mt-5 h-10 rounded-xl border border-white/10 px-4 text-sm" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function Avatar({ profile }: { profile: { display_name?: string; avatar_url?: string | null } | null }) {
  if (profile?.avatar_url) return <img src={profile.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />;
  const letter = (profile?.display_name || 'N').slice(0, 1).toUpperCase();
  return <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-cyan-300/80 to-violet-400 text-xs font-semibold text-black">{letter}</span>;
}

export default function AppShell() {
  return (
    <WorkspaceProvider>
      <Shell />
    </WorkspaceProvider>
  );
}

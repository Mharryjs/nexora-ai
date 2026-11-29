import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import supabase, { isSupabaseConfigured } from '../lib/supabase';

export type Suggestion = { title: string; prompt: string };
export type SiteSettings = {
  app_name: string;
  welcome_line: string;
  welcome_sub: string;
  suggestions: Suggestion[];
  accent: string;
  voice_enabled: boolean;
  uploads_enabled: boolean;
  cards_enabled: boolean;
  logo_url: string | null;
  updated_at: string | null;
};

const FALLBACK: SiteSettings = {
  app_name: 'NEXORA AI',
  welcome_line: 'Got something on your mind?',
  welcome_sub: 'Ask anything — from simple ideas to complex tasks. NEXORA AI is here to think with you.',
  suggestions: [],
  accent: 'cyan',
  voice_enabled: true,
  uploads_enabled: true,
  cards_enabled: true,
  logo_url: null,
  updated_at: null,
};

type SiteValue = {
  site: SiteSettings;
  connected: boolean;
  offline: boolean;
  refresh: () => Promise<SiteSettings | null>;
};

const SiteContext = createContext<SiteValue>({ site: FALLBACK, connected: false, offline: false, refresh: async () => null });

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [site, setSite] = useState<SiteSettings>(FALLBACK);
  const [connected, setConnected] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) return null; // guest deployments use FALLBACK site settings
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOffline(true);
      setConnected(false);
      return null;
    }
    try {
      const res = await fetch('/api/site', { cache: 'no-store' });
      if (!res.ok) throw new Error('site');
      const data = await res.json() as SiteSettings;
      setSite({ ...FALLBACK, ...data, suggestions: Array.isArray(data.suggestions) ? data.suggestions : [] });
      setConnected(true);
      setOffline(false);
      document.documentElement.dataset.accent = data.accent === 'violet' ? 'violet' : 'cyan';
      return data;
    } catch {
      setConnected(false);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    refresh();
    const poll = window.setInterval(refresh, 60000);
    const onFocus = () => { refresh(); };
    const onOnline = () => { setOffline(false); refresh(); };
    const onOffline = () => { setOffline(true); setConnected(false); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const channel = client.channel('site-settings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => { refresh(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'brand' }, () => { refresh(); })
      .subscribe();
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      client.removeChannel(channel);
    };
  }, [refresh]);

  const value = useMemo(() => ({ site, connected, offline, refresh }), [site, connected, offline, refresh]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite() {
  return useContext(SiteContext);
}

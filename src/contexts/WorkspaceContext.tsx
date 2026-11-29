import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import supabase, { isSupabaseConfigured } from '../lib/supabase';
import * as local from '../lib/localStore';
import type { Conversation, Folder, Notice, Profile, Settings } from '../types';

type SettingsRow = Settings & { geminiConfigured?: boolean };

export const GUEST_SETTINGS: SettingsRow = {
  user_id: 'guest',
  default_model: 'pro',
  speed_mode: true,
  voice_out: false,
  enter_to_send: true,
  show_timestamps: true,
};

type WorkspaceValue = {
  profile: Profile | null;
  conversations: Conversation[];
  folders: Folder[];
  notices: Notice[];
  settings: SettingsRow | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  setSettings: (s: SettingsRow) => void;
  setProfile: (p: Profile) => void;
  markNoticesRead: () => void;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [settings, setSettings] = useState<SettingsRow | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(isSupabaseConfigured ? null : false);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState('');

  const loadServer = useCallback(async () => {
    const [p, c, f, n, s] = await Promise.all([
      api<Profile>('/api/profile'),
      api<Conversation[]>('/api/conversations'),
      api<Folder[]>('/api/folders'),
      api<Notice[]>('/api/notifications'),
      api<SettingsRow>('/api/settings'),
    ]);
    setProfile(p);
    setConversations(Array.isArray(c) ? c : []);
    setFolders(Array.isArray(f) ? f : []);
    setNotices(Array.isArray(n) ? n : []);
    setSettings(s);
    setError('');
  }, []);

  const loadGuest = useCallback(async () => {
    setProfile(null);
    setConversations(await local.listConversations());
    setFolders([]);
    setNotices([]);
    setSettings(GUEST_SETTINGS);
    setError('');
  }, []);

  // Resolve the session once (only when Supabase env exists).
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthed(false);
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setAuthed(Boolean(data.session));
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(Boolean(session));
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (authed) await loadServer();
    else await loadGuest();
  }, [authed, loadServer, loadGuest]);

  useEffect(() => {
    if (authed === null) return;
    refresh()
      .catch((err: Error) => {
        if (authed) setError(err.message || 'Could not load workspace');
      })
      .finally(() => setLoading(false));
  }, [refresh, authed]);

  const markNoticesRead = useCallback(() => {
    setNotices((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value = useMemo(() => ({
    profile, conversations, folders, notices, settings, loading, error, refresh, setSettings, setProfile, markNoticesRead,
  }), [profile, conversations, folders, notices, settings, loading, error, refresh, setSettings, setProfile, markNoticesRead]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

const EMPTY: WorkspaceValue = {
  profile: null,
  conversations: [],
  folders: [],
  notices: [],
  settings: GUEST_SETTINGS,
  loading: false,
  error: '',
  refresh: async () => {},
  setSettings: () => {},
  setProfile: () => {},
  markNoticesRead: () => {},
};

export function useWorkspace() {
  return useContext(WorkspaceContext) ?? EMPTY;
}

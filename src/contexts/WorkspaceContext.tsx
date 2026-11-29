import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import type { Conversation, Folder, Notice, Profile, Settings } from '../types';

type SettingsRow = Settings & { geminiConfigured?: boolean };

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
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

  useEffect(() => {
    refresh()
      .catch((err: Error) => setError(err.message || 'Could not load workspace'))
      .finally(() => setLoading(false));
  }, [refresh]);

  const markNoticesRead = useCallback(() => {
    setNotices((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value = useMemo(() => ({
    profile, conversations, folders, notices, settings, loading, error, refresh, setSettings, setProfile, markNoticesRead,
  }), [profile, conversations, folders, notices, settings, loading, error, refresh, markNoticesRead]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

const EMPTY: WorkspaceValue = {
  profile: null,
  conversations: [],
  folders: [],
  notices: [],
  settings: null,
  loading: true,
  error: '',
  refresh: async () => {},
  setSettings: () => {},
  setProfile: () => {},
  markNoticesRead: () => {},
};

export function useWorkspace() {
  return useContext(WorkspaceContext) ?? EMPTY;
}

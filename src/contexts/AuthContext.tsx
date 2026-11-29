import { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import supabase, { isSupabaseConfigured } from '../lib/supabase';

type AuthValue = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  /** True when auth is unavailable (no Supabase env) — everyone is a guest. */
  authUnavailable: boolean;
};

const AuthContext = createContext<AuthValue>({ user: null, session: null, loading: !isSupabaseConfigured ? false : true, authUnavailable: !isSupabaseConfigured });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setUser(next?.user ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={{ user, session, loading, authUnavailable: !isSupabaseConfigured }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

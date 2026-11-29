import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True only when both the Supabase URL and anon key are provided to the build. */
export const isSupabaseConfigured = Boolean(url && key);

/**
 * Null when the environment is missing Supabase variables (local dev, previews).
 * In that state the app runs in guest mode: chat works with local persistence,
 * and server-backed features stay disabled instead of crashing at import time.
 */
const supabase: SupabaseClient | null = isSupabaseConfigured ? createClient(url!, key!) : null;

export default supabase;

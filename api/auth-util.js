import { readFileSync } from 'fs';
import supabase from './db-client.js';

export const PLAN_LIMITS = { free: 40, plus: 400, pro: 2000 };

export function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function preflight(req, res) {
  applyCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export async function requireUser(req, res) {
  const header = req.headers.authorization || '';
  const token = String(header).replace(/^Bearer\s+/i, '');
  if (!token) {
    res.status(401).json({ error: 'Sign in required.' });
    return null;
  }
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    res.status(401).json({ error: 'Session expired. Sign in again.' });
    return null;
  }
  return data.user;
}

function emailFromDeployConfig() {
  const paths = ['vercel.json', '../vercel.json', new URL('../vercel.json', import.meta.url)];
  for (const path of paths) {
    try {
      const raw = typeof path === 'string' ? readFileSync(path, 'utf8') : readFileSync(path, 'utf8');
      const parsed = JSON.parse(raw);
      const value = parsed?.env?.ADMIN_EMAIL || parsed?.env?.OWNER_EMAIL;
      if (value) return String(value).trim().toLowerCase();
    } catch { /* config not on this runtime path */ }
  }
  return '';
}

export function adminEmail() {
  const fromEnv = String(process.env.ADMIN_EMAIL || process.env.OWNER_EMAIL || '').trim().toLowerCase();
  if (fromEnv) return fromEnv;
  const fromFile = emailFromDeployConfig();
  if (fromFile) return fromFile;
  // This host does not inject custom env vars into serverless functions.
  // The value matches ADMIN_EMAIL in vercel.json so the session check still runs.
  return 'sswiftsite@gmail.com';
}

export function accountEmail(user, profile) {
  const identityEmail = Array.isArray(user?.identities)
    ? user.identities.map((item) => item?.identity_data?.email).find(Boolean)
    : '';
  return String(user?.email || user?.user_metadata?.email || identityEmail || profile?.email || '').trim().toLowerCase();
}

export function isOwnerAccount(user, profile) {
  const expected = adminEmail();
  const email = accountEmail(user, profile);
  if (!expected || !email) return false;
  return email === expected;
}

export function canManage(profile) {
  return profile?.role === 'owner';
}

export async function ensureProfile(user) {
  const { data: existing, error: readErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (readErr) throw readErr;
  const expected = adminEmail();
  const email = accountEmail(user, existing);
  if (existing) {
    const shouldOwn = Boolean(expected) && email === expected;
    if (shouldOwn && existing.role !== 'owner') {
      const { data, error } = await supabase.from('profiles').update({ role: 'owner' }).eq('user_id', user.id).select().single();
      if (error) throw error;
      return data;
    }
    if (expected && !shouldOwn && existing.role === 'owner') {
      const { data, error } = await supabase.from('profiles').update({ role: 'user' }).eq('user_id', user.id).select().single();
      if (error) throw error;
      return data;
    }
    return existing;
  }
  const meta = user.user_metadata || {};
  const row = {
    user_id: user.id,
    email: user.email || null,
    display_name: meta.display_name || meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : 'Member'),
    avatar_url: meta.avatar_url || meta.picture || null,
    role: expected && email === expected ? 'owner' : 'user',
    plan: 'free',
    bio: '',
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase.from('profiles').insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function ensureSettings(userId) {
  const { data: existing, error: readErr } = await supabase
    .from('settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (readErr) throw readErr;
  if (existing) return existing;
  const row = {
    user_id: userId,
    default_model: 'pro',
    speed_mode: true,
    voice_out: false,
    enter_to_send: true,
    show_timestamps: true,
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase.from('settings').insert(row).select().single();
  if (error) throw error;
  return data;
}

export function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function startOfUtcDay() {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
}

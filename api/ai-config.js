import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser, startOfUtcDay } from './auth-util.js';
import { GEMINI_MODEL, GEMINI_MODELS, geminiKey } from './gemini.js';

export const AI_DEFAULTS = {
  enabled: true,
  model: GEMINI_MODEL,
  daily_global_limit: 400,
  per_user_daily_limit: 30,
  max_concurrent: 4,
  quota_warnings: true,
};

export async function loadAiSettings() {
  const { data, error } = await supabase.from('ai_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  const row = data || AI_DEFAULTS;
  return {
    enabled: row.enabled !== false,
    model: GEMINI_MODELS.includes(row.model) ? row.model : GEMINI_MODEL,
    daily_global_limit: Number(row.daily_global_limit) || AI_DEFAULTS.daily_global_limit,
    per_user_daily_limit: Number(row.per_user_daily_limit) || AI_DEFAULTS.per_user_daily_limit,
    max_concurrent: Number(row.max_concurrent) || AI_DEFAULTS.max_concurrent,
    quota_warnings: row.quota_warnings !== false,
  };
}

export async function usageSnapshot() {
  const start = startOfUtcDay();
  const { data, error } = await supabase
    .from('usage_events')
    .select('event_type,created_at')
    .in('event_type', ['gemini_chat', 'gemini_error'])
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  const rows = data || [];
  const chats = rows.filter((row) => row.event_type === 'gemini_chat');
  const failed = rows.filter((row) => row.event_type === 'gemini_error');
  return {
    totalRequests: chats.length,
    dailyRequests: chats.filter((row) => row.created_at >= start).length,
    failedRequests: failed.length,
    failedToday: failed.filter((row) => row.created_at >= start).length,
  };
}

export async function acquireSlot(userId, maxConcurrent) {
  const stale = new Date(Date.now() - 120000).toISOString();
  await supabase.from('ai_inflight').delete().lt('started_at', stale);
  const { count, error } = await supabase.from('ai_inflight').select('id', { count: 'exact', head: true });
  if (error) throw error;
  if ((count || 0) >= maxConcurrent) return null;
  const { data, error: insErr } = await supabase.from('ai_inflight').insert({
    user_id: userId,
    started_at: new Date().toISOString(),
  }).select().single();
  if (insErr) throw insErr;
  return data.id;
}

export async function releaseSlot(id) {
  if (!id) return;
  await supabase.from('ai_inflight').delete().eq('id', id);
}

function publicSettings(settings, usage) {
  return {
    ...settings,
    ...usage,
    provider: 'gemini',
    configured: Boolean(geminiKey()),
    status: geminiKey() ? 'untested' : 'missing',
    models: GEMINI_MODELS,
  };
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can manage the shared AI settings.' });
    if (req.method === 'GET') {
      return res.status(200).json(publicSettings(await loadAiSettings(), await usageSnapshot()));
    }
    if (req.method === 'PUT') {
      const body = req.body || {};
      if (['apiKey', 'api_key', 'gemini_key', 'GEMINI_API_KEY', 'key', 'secret'].some((name) => name in body)) {
        return res.status(400).json({ error: 'API keys cannot be saved from the browser. Set GEMINI_API_KEY in the server environment.' });
      }
      const current = await loadAiSettings();
      const next = {
        id: 1,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
        model: GEMINI_MODELS.includes(body.model) ? body.model : current.model,
        daily_global_limit: clamp(body.daily_global_limit, 1, 5000, current.daily_global_limit),
        per_user_daily_limit: clamp(body.per_user_daily_limit, 1, 500, current.per_user_daily_limit),
        max_concurrent: clamp(body.max_concurrent, 1, 20, current.max_concurrent),
        quota_warnings: typeof body.quota_warnings === 'boolean' ? body.quota_warnings : current.quota_warnings,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('ai_settings').upsert(next);
      if (error) throw error;
      return res.status(200).json(publicSettings(next, await usageSnapshot()));
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('AI config failed');
    return res.status(500).json({ error: 'Could not update AI settings.' });
  }
}

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

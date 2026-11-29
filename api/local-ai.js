import supabase from './db-client.js';
import { PLAN_LIMITS, ensureProfile, isOwnerAccount, preflight, requireUser, startOfUtcDay } from './auth-util.js';

export const LOCAL_MODELS = [
  'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  'SmolLM2-360M-Instruct-q4f16_1-MLC',
  'Llama-3.2-1B-Instruct-q4f16_1-MLC',
];

const DEFAULTS = {
  enabled: true,
  model_id: LOCAL_MODELS[0],
  instructions: 'You are NEXORA. Be direct and useful. If the user writes English, reply in English. If they write Roman Urdu in Latin letters, reply in Roman Urdu and never use Urdu script. If they mix both, reply in that mix. Keep the chosen language for the thread.',
};

async function loadSettings() {
  const { data, error } = await supabase.from('local_ai_settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  return {
    enabled: data?.enabled !== false,
    model_id: LOCAL_MODELS.includes(data?.model_id) ? data.model_id : DEFAULTS.model_id,
    instructions: data?.instructions || DEFAULTS.instructions,
  };
}

async function counts() {
  const start = startOfUtcDay();
  const { data, error } = await supabase.from('usage_events').select('event_type,created_at').in('event_type', ['local_session', 'local_error']).limit(1000);
  if (error) throw error;
  const rows = data || [];
  const sessions = rows.filter((row) => row.event_type === 'local_session');
  const failed = rows.filter((row) => row.event_type === 'local_error');
  return {
    totalSessions: sessions.length,
    sessionsToday: sessions.filter((row) => row.created_at >= start).length,
    failed: failed.length,
  };
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (req.method === 'GET') {
      if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can view local AI controls.' });
      return res.status(200).json({ ...(await loadSettings()), ...(await counts()), models: LOCAL_MODELS, vllm: false });
    }
    if (req.method === 'PUT') {
      if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can change local AI settings.' });
      const body = req.body || {};
      const current = await loadSettings();
      const next = {
        id: 1,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
        model_id: LOCAL_MODELS.includes(body.model_id) ? body.model_id : current.model_id,
        instructions: typeof body.instructions === 'string' ? body.instructions.slice(0, 2000) : current.instructions,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('local_ai_settings').upsert(next);
      if (error) throw error;
      const saved = await loadSettings();
      return res.status(200).json({ ...saved, ...(await counts()), models: LOCAL_MODELS, updated_at: next.updated_at });
    }
    if (req.method === 'POST') {
      const settings = await loadSettings();
      if (req.body?.action === 'error') {
        await supabase.from('usage_events').insert({
          user_id: user.id,
          event_type: 'local_error',
          tokens: 0,
          model: settings.model_id,
          provider: 'webllm',
          created_at: new Date().toISOString(),
        });
        return res.status(200).json({ ok: true });
      }
      if (!settings.enabled) return res.status(503).json({ error: 'The owner has turned off the local AI engine.' });
      const limit = Math.min(PLAN_LIMITS[profile.plan] || PLAN_LIMITS.free, 30);
      const { count, error: countErr } = await supabase.from('usage_events').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('event_type', 'local_session').gte('created_at', startOfUtcDay());
      if (countErr) throw countErr;
      if ((count || 0) >= limit) return res.status(429).json({ error: `Daily local session limit reached (${limit}). This is not unlimited.` });
      await supabase.from('usage_events').insert({
        user_id: user.id,
        event_type: 'local_session',
        tokens: 0,
        model: settings.model_id,
        provider: 'webllm',
        created_at: new Date().toISOString(),
      });
      return res.status(200).json({ ok: true, model_id: settings.model_id, instructions: settings.instructions });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Local AI failed');
    return res.status(500).json({ error: 'Local AI request failed.' });
  }
}

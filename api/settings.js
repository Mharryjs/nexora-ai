import supabase from './db-client.js';
import { ensureSettings, preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const settings = await ensureSettings(user.id);
      return res.status(200).json({
        ...settings,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        provider: 'gemini',
        engine: process.env.GEMINI_API_KEY ? 'gemini' : 'nexora-core',
      });
    }
    if (req.method === 'PUT') {
      await ensureSettings(user.id);
      const allowed = ['default_model', 'speed_mode', 'voice_out', 'enter_to_send', 'show_timestamps'];
      const patch = {};
      for (const key of allowed) {
        if (req.body?.[key] !== undefined) patch[key] = req.body[key];
      }
      if (patch.default_model && !['core', 'fast', 'pro'].includes(patch.default_model)) {
        return res.status(400).json({ error: 'Unknown model.' });
      }
      const { data, error } = await supabase.from('settings').update(patch).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json({ ...data, geminiConfigured: Boolean(process.env.GEMINI_API_KEY), provider: 'gemini' });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Settings failed' });
  }
}

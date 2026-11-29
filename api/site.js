import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

const DEFAULTS = {
  app_name: 'NEXORA AI',
  welcome_line: 'Got something on your mind?',
  welcome_sub: 'Ask anything — from simple ideas to complex tasks. NEXORA AI is here to think with you.',
  suggestions: [],
  accent: 'cyan',
  voice_enabled: true,
  uploads_enabled: true,
  cards_enabled: true,
};

async function loadSite() {
  const [{ data: site, error }, { data: brand }] = await Promise.all([
    supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('brand').select('logo_url, updated_at').order('id', { ascending: true }).limit(1).maybeSingle(),
  ]);
  if (error) throw error;
  return {
    ...DEFAULTS,
    ...(site || {}),
    suggestions: Array.isArray(site?.suggestions) ? site.suggestions : DEFAULTS.suggestions,
    logo_url: brand?.logo_url || null,
    updated_at: site?.updated_at || null,
  };
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET') {
      return res.status(200).json(await loadSite());
    }
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can change live settings.' });
    if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });
    const body = req.body || {};
    if (['apiKey', 'api_key', 'GEMINI_API_KEY', 'secret', 'key'].some((name) => name in body)) {
      return res.status(400).json({ error: 'Secrets cannot be saved from the browser.' });
    }
    const current = await loadSite();
    const suggestions = Array.isArray(body.suggestions)
      ? body.suggestions.slice(0, 6).map((item) => ({
        title: String(item?.title || '').slice(0, 48),
        prompt: String(item?.prompt || '').slice(0, 500),
      })).filter((item) => item.title)
      : current.suggestions;
    const next = {
      id: 1,
      app_name: clip(body.app_name, current.app_name, 40),
      welcome_line: clip(body.welcome_line, current.welcome_line, 80),
      welcome_sub: clip(body.welcome_sub, current.welcome_sub, 180),
      suggestions,
      accent: ['cyan', 'violet'].includes(body.accent) ? body.accent : current.accent,
      voice_enabled: typeof body.voice_enabled === 'boolean' ? body.voice_enabled : current.voice_enabled,
      uploads_enabled: typeof body.uploads_enabled === 'boolean' ? body.uploads_enabled : current.uploads_enabled,
      cards_enabled: typeof body.cards_enabled === 'boolean' ? body.cards_enabled : current.cards_enabled,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('site_settings').upsert(next);
    if (error) throw error;
    const saved = await loadSite();
    if (saved.updated_at !== next.updated_at) {
      return res.status(500).json({ error: 'Save failed. The database did not confirm the change.' });
    }
    return res.status(200).json(saved);
  } catch (err) {
    console.error('Site settings failed');
    return res.status(500).json({ error: 'Save failed.' });
  }
}

function clip(value, fallback, max) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : fallback;
}

import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

const DEFAULTS = {
  website_title: 'NEXORA AI Official',
  creator_name: '',
  about: 'NEXORA AI is a private assistant workspace.',
  mission: 'Give people a calm place to think with an assistant.',
  vision: 'A reliable assistant on the web and as an installed app.',
  contact_email: '',
  homepage_intro: 'A private AI workspace for writing, planning, and problem solving.',
};

async function load() {
  const [{ data, error }, { data: brand }] = await Promise.all([
    supabase.from('website_content').select('*').eq('id', 1).maybeSingle(),
    supabase.from('brand').select('logo_url').order('id', { ascending: true }).limit(1).maybeSingle(),
  ]);
  if (error) throw error;
  return { ...DEFAULTS, ...(data || {}), logo_url: brand?.logo_url || null };
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET') return res.status(200).json(await load());
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can edit the official website.' });
    if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });
    const body = req.body || {};
    const next = {
      id: 1,
      website_title: String(body.website_title || DEFAULTS.website_title).slice(0, 80),
      creator_name: String(body.creator_name || '').slice(0, 80),
      about: String(body.about || DEFAULTS.about).slice(0, 800),
      mission: String(body.mission || DEFAULTS.mission).slice(0, 400),
      vision: String(body.vision || DEFAULTS.vision).slice(0, 400),
      contact_email: String(body.contact_email || '').slice(0, 120),
      homepage_intro: String(body.homepage_intro || DEFAULTS.homepage_intro).slice(0, 240),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('website_content').upsert(next);
    if (error) throw error;
    const saved = await load();
    if (saved.updated_at !== next.updated_at) return res.status(500).json({ error: 'Save failed. The database did not confirm the change.' });
    return res.status(200).json(saved);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Website update failed' });
  }
}

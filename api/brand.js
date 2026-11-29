import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

async function currentBrand() {
  const { data, error } = await supabase.from('brand').select('*').order('id', { ascending: true }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET') {
      const brand = await currentBrand();
      return res.status(200).json({ logo_url: brand?.logo_url || null, updated_at: brand?.updated_at || null });
    }
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (!isOwnerAccount(user, profile)) {
      return res.status(403).json({ error: 'Only the owner can change the logo.' });
    }
    if (req.method === 'PUT') {
      const logo_url = req.body?.logo_url ? String(req.body.logo_url).slice(0, 500) : null;
      const existing = await currentBrand();
      const patch = { logo_url, updated_by: user.id, updated_at: new Date().toISOString() };
      const query = existing
        ? supabase.from('brand').update(patch).eq('id', existing.id)
        : supabase.from('brand').insert(patch);
      const { data, error } = await query.select().single();
      if (error) throw error;
      return res.status(200).json({ logo_url: data.logo_url });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Brand update failed' });
  }
}

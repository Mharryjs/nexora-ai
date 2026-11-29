import supabase from './db-client.js';
import { ensureProfile, preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const profile = await ensureProfile(user);
      return res.status(200).json(profile);
    }
    if (req.method === 'PUT') {
      const profile = await ensureProfile(user);
      if (req.body && ('role' in req.body || 'plan' in req.body || 'user_id' in req.body)) {
        return res.status(400).json({ error: 'Roles and plans cannot be changed from a profile update.' });
      }
      const { display_name, bio, avatar_url } = req.body || {};
      const patch = {};
      if (typeof display_name === 'string') {
        if (!display_name.trim()) return res.status(400).json({ error: 'Name cannot be empty.' });
        patch.display_name = display_name.trim().slice(0, 80);
      }
      if (typeof bio === 'string') patch.bio = bio.slice(0, 500);
      if (typeof avatar_url === 'string') patch.avatar_url = avatar_url;
      const { data, error } = await supabase.from('profiles').update(patch).eq('user_id', profile.user_id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Profile failed' });
  }
}

import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30);
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'PUT') {
      const { id, all } = req.body || {};
      if (all) {
        const { error } = await supabase.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
      if (!id) return res.status(400).json({ error: 'Missing notification id.' });
      const { data, error } = await supabase.from('notifications').update({ read: true }).eq('id', id).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Notifications failed' });
  }
}

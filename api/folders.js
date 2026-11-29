import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('folders').select('*').eq('user_id', user.id).order('name', { ascending: true });
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'POST') {
      const name = String(req.body?.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Folder name is required.' });
      const { data, error } = await supabase.from('folders').insert({
        user_id: user.id,
        name: name.slice(0, 48),
        color: req.body?.color || '#7aa6ff',
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (req.method === 'PUT') {
      const { id, name, color } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Missing folder id.' });
      const patch = {};
      if (typeof name === 'string') {
        if (!name.trim()) return res.status(400).json({ error: 'Folder name is required.' });
        patch.name = name.trim().slice(0, 48);
      }
      if (typeof color === 'string') patch.color = color;
      const { data, error } = await supabase.from('folders').update(patch).eq('id', id).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      if (!id) return res.status(400).json({ error: 'Missing folder id.' });
      await supabase.from('conversations').update({ folder_id: null }).eq('folder_id', id).eq('user_id', user.id);
      const { error } = await supabase.from('folders').delete().eq('id', id).eq('user_id', user.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Folders failed' });
  }
}

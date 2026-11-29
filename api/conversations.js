import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('user_id', user.id)
        .eq('archived', false)
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(80);
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'POST') {
      const { title, folder_id, model, speed } = req.body || {};
      const row = {
        user_id: user.id,
        title: (title || 'New chat').slice(0, 80),
        folder_id: folder_id || null,
        model: model || 'pro',
        speed: speed !== false,
        pinned: false,
        archived: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('conversations').insert(row).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (req.method === 'PUT') {
      const { id, title, folder_id, pinned, archived, model, speed } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Missing conversation id.' });
      const patch = { updated_at: new Date().toISOString() };
      if (typeof title === 'string') patch.title = title.trim().slice(0, 80) || 'New chat';
      if (folder_id === null || typeof folder_id === 'number') patch.folder_id = folder_id;
      if (typeof pinned === 'boolean') patch.pinned = pinned;
      if (typeof archived === 'boolean') patch.archived = archived;
      if (typeof model === 'string') patch.model = model;
      if (typeof speed === 'boolean') patch.speed = speed;
      const { data, error } = await supabase.from('conversations').update(patch).eq('id', id).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      if (!id) return res.status(400).json({ error: 'Missing conversation id.' });
      await supabase.from('messages').delete().eq('conversation_id', id).eq('user_id', user.id);
      const { error } = await supabase.from('conversations').delete().eq('id', id).eq('user_id', user.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Conversations failed' });
  }
}

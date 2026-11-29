import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('library_items').select('*').eq('user_id', user.id).order('starred', { ascending: false }).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'POST') {
      const title = String(req.body?.title || '').trim();
      const content = String(req.body?.content || '').trim();
      if (!title || !content) return res.status(400).json({ error: 'Title and content are required.' });
      const { data, error } = await supabase.from('library_items').insert({
        user_id: user.id,
        title: title.slice(0, 120),
        kind: req.body?.kind || 'note',
        content,
        tags: req.body?.tags || '',
        starred: !!req.body?.starred,
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (req.method === 'PUT') {
      const { id, title, content, kind, tags, starred } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Missing item id.' });
      const patch = {};
      if (typeof title === 'string') patch.title = title.trim().slice(0, 120);
      if (typeof content === 'string') patch.content = content;
      if (typeof kind === 'string') patch.kind = kind;
      if (typeof tags === 'string') patch.tags = tags;
      if (typeof starred === 'boolean') patch.starred = starred;
      const { data, error } = await supabase.from('library_items').update(patch).eq('id', id).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      if (!id) return res.status(400).json({ error: 'Missing item id.' });
      const { error } = await supabase.from('library_items').delete().eq('id', id).eq('user_id', user.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Library failed' });
  }
}

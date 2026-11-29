import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

function safe(q) {
  return String(q || '').replace(/[%_]/g, ' ').trim().slice(0, 80);
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    const q = safe(req.query.q);
    if (!q) return res.status(200).json({ conversations: [], messages: [], library: [] });
    const like = `%${q}%`;
    const [convos, msgs, library] = await Promise.all([
      supabase.from('conversations').select('id, title, updated_at, folder_id').eq('user_id', user.id).ilike('title', like).limit(20),
      supabase.from('messages').select('id, conversation_id, role, content, created_at').eq('user_id', user.id).ilike('content', like).order('created_at', { ascending: false }).limit(20),
      supabase.from('library_items').select('id, title, kind, content, created_at').eq('user_id', user.id).or(`title.ilike.${like},content.ilike.${like}`).limit(20),
    ]);
    if (convos.error) throw convos.error;
    if (msgs.error) throw msgs.error;
    if (library.error) throw library.error;
    return res.status(200).json({
      conversations: convos.data || [],
      messages: msgs.data || [],
      library: library.data || [],
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Search failed' });
  }
}

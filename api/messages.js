import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const conversationId = req.query.conversationId;
      if (!conversationId) return res.status(400).json({ error: 'Missing conversationId.' });
      const { data: convo, error: cErr } = await supabase
        .from('conversations')
        .select('id')
        .eq('id', conversationId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (cErr) throw cErr;
      if (!convo) return res.status(404).json({ error: 'Conversation not found.' });
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('id', { ascending: true });
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'POST') {
      const { conversationId, role, content, attachments, model, provider } = req.body || {};
      if (!conversationId || !content) return res.status(400).json({ error: 'Missing message.' });
      if (role && !['user', 'assistant'].includes(role)) return res.status(400).json({ error: 'Only user and assistant messages can be saved here.' });
      const { data: convo } = await supabase.from('conversations').select('id').eq('id', conversationId).eq('user_id', user.id).maybeSingle();
      if (!convo) return res.status(404).json({ error: 'Conversation not found.' });
      const { data, error } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: role || 'assistant',
        content: String(content).slice(0, 32000),
        attachments: attachments || null,
        model: model || null,
        provider: provider || 'nexora-core',
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (req.method === 'DELETE') {
      const conversationId = req.query.conversationId;
      const messageId = req.query.id;
      if (!conversationId || !messageId) return res.status(400).json({ error: 'Missing conversationId or id.' });
      const { data: convo } = await supabase.from('conversations').select('id').eq('id', conversationId).eq('user_id', user.id).maybeSingle();
      if (!convo) return res.status(404).json({ error: 'Conversation not found.' });
      const { error } = await supabase.from('messages').delete().eq('id', messageId).eq('user_id', user.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Messages failed' });
  }
}

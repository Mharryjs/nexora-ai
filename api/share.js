import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';
import { randomBytes } from 'crypto';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET') {
      const token = req.query.token;
      if (!token) return res.status(400).json({ error: 'Missing token.' });
      const { data: convo, error } = await supabase.from('conversations').select('id, title, created_at, share_token').eq('share_token', token).maybeSingle();
      if (error) throw error;
      if (!convo) return res.status(404).json({ error: 'This share link is not active.' });
      const { data: messages, error: mErr } = await supabase.from('messages').select('id, role, content, created_at, provider').eq('conversation_id', convo.id).order('id', { ascending: true });
      if (mErr) throw mErr;
      return res.status(200).json({ title: convo.title, created_at: convo.created_at, messages: messages || [] });
    }
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'POST' && req.body?.action === 'fork') {
      const token = req.body.token;
      const { data: convo } = await supabase.from('conversations').select('*').eq('share_token', token).maybeSingle();
      if (!convo) return res.status(404).json({ error: 'This share link is not active.' });
      const { data: created, error } = await supabase.from('conversations').insert({
        user_id: user.id,
        title: convo.title || 'Shared chat',
        model: 'pro',
        speed: true,
        pinned: false,
        archived: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      const { data: messages } = await supabase.from('messages').select('*').eq('conversation_id', convo.id).order('id', { ascending: true });
      if (messages?.length) {
        await supabase.from('messages').insert(messages.map((m) => ({
          conversation_id: created.id,
          user_id: user.id,
          role: m.role,
          content: m.content,
          attachments: m.attachments,
          model: m.model,
          provider: m.provider,
          created_at: m.created_at,
        })));
      }
      return res.status(201).json(created);
    }
    if (req.method === 'POST') {
      const id = req.body?.conversationId;
      if (!id) return res.status(400).json({ error: 'Missing conversation.' });
      const token = randomBytes(9).toString('hex');
      const { data, error } = await supabase.from('conversations').update({
        share_token: token,
        updated_at: new Date().toISOString(),
      }).eq('id', id).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json({ token, path: `/share/${token}` });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Share failed' });
  }
}

import supabase from './db-client.js';
import { ensureProfile, preflight, requireUser } from './auth-util.js';
import { randomBytes } from 'crypto';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET' && req.query.token) {
      const { data, error } = await supabase.from('invites').select('email, status, token, user_id').eq('token', req.query.token).maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Invite not found.' });
      const { data: profile } = await supabase.from('profiles').select('display_name').eq('user_id', data.user_id).maybeSingle();
      return res.status(200).json({ email: data.email, status: data.status, fromName: profile?.display_name || 'A NEXORA member' });
    }
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('invites').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }
    if (req.method === 'POST') {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email.' });
      const profile = await ensureProfile(user);
      const token = randomBytes(9).toString('hex');
      const { data, error } = await supabase.from('invites').insert({
        user_id: user.id,
        email,
        token,
        status: 'pending',
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      await supabase.from('notifications').insert({
        user_id: user.id,
        title: `Invite ready for ${email}`,
        body: 'Email delivery is not connected. Share the copied link directly.',
        read: false,
        href: '/settings',
        created_at: new Date().toISOString(),
      });
      return res.status(201).json({ ...data, fromName: profile.display_name, path: `/login?invite=${token}` });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Invites failed' });
  }
}

import supabase from './db-client.js';
import { preflight, requireUser } from './auth-util.js';

const CATALOG = [
  { provider: 'slack', label: 'Slack', blurb: 'Keep a channel name for answers you want to hand off.' },
  { provider: 'notion', label: 'Notion', blurb: 'Remember the workspace where long notes should land.' },
  { provider: 'drive', label: 'Drive', blurb: 'Mark the drive you use for source files.' },
  { provider: 'github', label: 'GitHub', blurb: 'Store the org or user you review code against.' },
  { provider: 'calendar', label: 'Calendar', blurb: 'Note the calendar you plan work on.' },
  { provider: 'figma', label: 'Figma', blurb: 'Save the team where design files live.' },
  { provider: 'linear', label: 'Linear', blurb: 'Point issues at a team key you choose.' },
  { provider: 'zapier', label: 'Zapier', blurb: 'Hold a label for the automation you intend to trigger.' },
];

async function ensureCatalog(userId) {
  const { data, error } = await supabase.from('integrations').select('*').eq('user_id', userId);
  if (error) throw error;
  if (data && data.length) return data;
  const rows = CATALOG.map((item) => ({
    user_id: userId,
    provider: item.provider,
    label: item.label,
    blurb: item.blurb,
    status: 'available',
    config: {},
    connected_at: null,
  }));
  const { data: inserted, error: insErr } = await supabase.from('integrations').insert(rows).select();
  if (insErr) throw insErr;
  return inserted || [];
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const data = await ensureCatalog(user.id);
      data.sort((a, b) => a.label.localeCompare(b.label));
      return res.status(200).json(data);
    }
    if (req.method === 'PUT') {
      const { id, status, workspace, note } = req.body || {};
      if (!id) return res.status(400).json({ error: 'Missing integration id.' });
      const next = status === 'connected' ? 'connected' : 'available';
      if (next === 'connected' && !String(workspace || '').trim()) {
        return res.status(400).json({ error: 'Add a workspace or account name to connect.' });
      }
      const patch = {
        status: next,
        config: next === 'connected' ? { workspace: String(workspace).trim().slice(0, 80), note: String(note || '').slice(0, 240) } : {},
        connected_at: next === 'connected' ? new Date().toISOString() : null,
      };
      const { data, error } = await supabase.from('integrations').update(patch).eq('id', id).eq('user_id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Integrations failed' });
  }
}

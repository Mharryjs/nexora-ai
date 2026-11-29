import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

function coarse(ua) {
  const text = String(ua || '');
  const browser = /Edg\//.test(text) ? 'Edge' : /Chrome\//.test(text) ? 'Chrome' : /Safari\//.test(text) ? 'Safari' : /Firefox\//.test(text) ? 'Firefox' : 'Other';
  const device = /Android/.test(text) ? 'Android' : /iPhone|iPad/.test(text) ? 'iOS' : /Windows/.test(text) ? 'Windows' : /Mac OS/.test(text) ? 'macOS' : 'Other';
  return { browser, device };
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    if (req.method === 'POST') {
      const type = String(req.body?.event_type || '');
      if (!['login', 'session_start', 'heartbeat', 'session_end', 'install', 'subscription_change'].includes(type)) {
        return res.status(400).json({ error: 'Unknown event.' });
      }
      const parsed = coarse(req.headers['user-agent']);
      const row = {
        user_id: user.id,
        event_type: type,
        session_id: String(req.body?.session_id || '').slice(0, 40),
        device: parsed.device,
        browser: parsed.browser,
        duration_seconds: type === 'session_end' ? Math.max(0, Math.min(86400, Number(req.body?.duration_seconds) || 0)) : null,
        created_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('analytics_events').insert(row);
      if (error) throw error;
      return res.status(201).json({ ok: true });
    }
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can view analytics.' });
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [{ data: events, error }, { data: profiles }, { data: convos }, { count: messageCount }, { data: usage }] = await Promise.all([
      supabase.from('analytics_events').select('user_id,event_type,device,browser,duration_seconds,created_at').gte('created_at', since).limit(1000),
      supabase.from('profiles').select('user_id,plan,created_at'),
      supabase.from('conversations').select('id'),
      supabase.from('messages').select('id', { count: 'exact', head: true }),
      supabase.from('usage_events').select('event_type,created_at').limit(1000),
    ]);
    if (error) throw error;
    const rows = events || [];
    const now = Date.now();
    const active = (days) => new Set(rows.filter((row) => ['login', 'session_start', 'heartbeat', 'session_end'].includes(row.event_type) && now - new Date(row.created_at).getTime() <= days * 86400000).map((row) => row.user_id)).size;
    const durations = rows.filter((row) => row.event_type === 'session_end' && row.duration_seconds != null);
    const totalDuration = durations.reduce((sum, row) => sum + Number(row.duration_seconds || 0), 0);
    const countBy = (key) => rows.reduce((acc, row) => { const name = row[key] || 'Unknown'; acc[name] = (acc[name] || 0) + 1; return acc; }, {});
    const plans = (profiles || []).reduce((acc, row) => { acc[row.plan || 'free'] = (acc[row.plan || 'free'] || 0) + 1; return acc; }, {});
    const usageRows = usage || [];
    return res.status(200).json({
      measured: true,
      note: 'Counts come from stored events. Session duration is measured only for sessions that ended. Open sessions are not estimated.',
      users: (profiles || []).length,
      newRegistrations30d: (profiles || []).filter((row) => row.created_at && now - new Date(row.created_at).getTime() <= 30 * 86400000).length,
      dau: active(1),
      wau: active(7),
      mau: active(30),
      conversations: (convos || []).length,
      messages: messageCount || 0,
      aiRequests: usageRows.filter((row) => ['chat', 'gemini_chat', 'local_session'].includes(row.event_type)).length,
      failedAi: usageRows.filter((row) => ['gemini_error', 'local_error'].includes(row.event_type)).length,
      plans,
      devices: countBy('device'),
      browsers: countBy('browser'),
      installs: rows.filter((row) => row.event_type === 'install').length,
      sessionsEnded: durations.length,
      totalSessionSeconds: totalDuration,
      averageSessionSeconds: durations.length ? Math.round(totalDuration / durations.length) : null,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Analytics failed' });
  }
}

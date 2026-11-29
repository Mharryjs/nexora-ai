import supabase from './db-client.js';
import { PLAN_LIMITS, dayKey, ensureProfile, preflight, requireUser, startOfUtcDay } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    const profile = await ensureProfile(user);
    const since = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from('usage_events')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(400);
    if (error) throw error;
    const events = data || [];
    const byDayMap = new Map();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      byDayMap.set(d.toISOString().slice(0, 10), { day: d.toISOString().slice(0, 10), tokens: 0, events: 0 });
    }
    for (const ev of events) {
      const key = dayKey(ev.created_at);
      if (!byDayMap.has(key) || key < since) continue;
      const row = byDayMap.get(key);
      row.tokens += ev.tokens || 0;
      row.events += 1;
    }
    const usedToday = events.filter((e) => e.event_type === 'chat' && e.created_at >= startOfUtcDay()).length;
    return res.status(200).json({
      plan: profile.plan,
      limit: PLAN_LIMITS[profile.plan] || PLAN_LIMITS.free,
      usedToday,
      totals: {
        events: events.length,
        tokens: events.reduce((n, e) => n + (e.tokens || 0), 0),
        chats: events.filter((e) => e.event_type === 'chat').length,
      },
      byDay: [...byDayMap.values()],
      recent: events.slice(0, 12),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Usage failed' });
  }
}

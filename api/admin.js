import supabase from './db-client.js';
import { PLAN_LIMITS, adminEmail, ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    const me = await ensureProfile(user);
    if (!isOwnerAccount(user, me)) return res.status(403).json({ error: 'Access Denied: Only sswiftsite@gmail.com has owner privileges' });

    if (req.method === 'GET') {
      const [profiles, usage, convos, tickets] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: true }),
        supabase.from('usage_events').select('*').order('created_at', { ascending: false }).limit(500),
        supabase.from('conversations').select('id, user_id'),
        supabase.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(20),
      ]);
      if (profiles.error) throw profiles.error;
      if (usage.error) throw usage.error;
      if (convos.error) throw convos.error;
      const users = (profiles.data || []).map((p) => {
        const events = (usage.data || []).filter((e) => e.user_id === p.user_id);
        return {
          ...p,
          chats: (convos.data || []).filter((c) => c.user_id === p.user_id).length,
          tokens: events.reduce((n, e) => n + (e.tokens || 0), 0),
          events: events.length,
          limit: PLAN_LIMITS[p.plan] || PLAN_LIMITS.free,
        };
      });
      const byPlan = users.reduce((acc, u) => {
        acc[u.plan] = (acc[u.plan] || 0) + 1;
        return acc;
      }, {});
      return res.status(200).json({
        users,
        byPlan,
        totals: {
          users: users.length,
          tokens: users.reduce((n, u) => n + u.tokens, 0),
          conversations: (convos.data || []).length,
          events: (usage.data || []).length,
        },
        recent: (usage.data || []).slice(0, 15),
        tickets: tickets.data || [],
        owner: true,
        adminEmailConfigured: Boolean(adminEmail()),
        gemini: {
          provider: 'gemini',
          model: 'gemini-3.8-flash',
          configured: Boolean(process.env.GEMINI_API_KEY),
          status: process.env.GEMINI_API_KEY ? 'untested' : 'missing',
        },
        adminPasswordConfigured: Boolean(process.env.ADMIN_PASSWORD),
      });
    }

    if (req.method === 'PUT') {
      const { user_id, plan, role } = req.body || {};
      if (!user_id) return res.status(400).json({ error: 'Missing user.' });
      if (role && user_id === user.id) return res.status(400).json({ error: 'You cannot change your own role.' });
      if (role === 'owner') return res.status(400).json({ error: 'The owner role is assigned only from ADMIN_EMAIL.' });
      if (typeof req.body?.suspended === 'boolean' || req.body?.custom_daily_limit !== undefined) {
        await supabase.from('account_flags').upsert({
          user_id,
          suspended: Boolean(req.body?.suspended),
          custom_daily_limit: req.body?.custom_daily_limit ? Number(req.body.custom_daily_limit) : null,
          updated_at: new Date().toISOString(),
        });
        await supabase.from('audit_logs').insert({ actor_id: user.id, action: req.body?.suspended ? 'account_suspended' : 'account_updated', detail: user_id, created_at: new Date().toISOString() });
      }
      const patch = {};
      if (!plan && !role) return res.status(200).json({ ok: true });
      if (plan) {
        if (!PLAN_LIMITS[plan]) return res.status(400).json({ error: 'Unknown plan.' });
        patch.plan = plan;
      }
      const { data: target } = await supabase.from('profiles').select('role').eq('user_id', user_id).maybeSingle();
      if (target?.role === 'owner') return res.status(403).json({ error: 'The owner account cannot be changed here.' });
      if (role) {
        if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Unknown role.' });
        patch.role = role;
      }
      const { data, error } = await supabase.from('profiles').update(patch).eq('user_id', user_id).select().single();
      if (error) throw error;
      if (plan) {
        await supabase.from('subscriptions').insert({
          user_id,
          plan_slug: plan,
          status: 'active',
          note: `Set by admin ${me.email || me.user_id}`,
          started_at: new Date().toISOString(),
        });
      }
      return res.status(200).json(data);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Admin failed' });
  }
}

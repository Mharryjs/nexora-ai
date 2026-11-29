import supabase from './db-client.js';
import { ensureProfile, preflight, requireUser } from './auth-util.js';

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET' && req.query.public === '1') {
      const [{ data, error }, { data: controls }] = await Promise.all([
        supabase.from('plans').select('*').order('sort', { ascending: true }),
        supabase.from('plan_controls').select('slug, daily_limit, enabled, duration_days'),
      ]);
      if (error) throw error;
      const plans = (data || []).map((plan) => ({ ...plan, ...(controls || []).find((row) => row.slug === plan.slug) })).filter((plan) => plan.enabled !== false);
      return res.status(200).json({ plans });
    }
    const user = await requireUser(req, res);
    if (!user) return;
    if (req.method === 'GET') {
      const profile = await ensureProfile(user);
      const [{ data, error }, { data: controls }] = await Promise.all([
        supabase.from('plans').select('*').order('sort', { ascending: true }),
        supabase.from('plan_controls').select('*'),
      ]);
      if (error) throw error;
      const visible = (data || []).map((plan) => ({
        ...plan,
        ...(controls || []).find((row) => row.slug === plan.slug),
      })).filter((plan) => plan.enabled !== false);
      const { data: subs } = await supabase.from('subscriptions').select('*').eq('user_id', user.id).order('started_at', { ascending: false }).limit(5);
      return res.status(200).json({ plans: visible, current: profile.plan, history: subs || [] });
    }
    if (req.method === 'POST') {
      const slug = String(req.body?.slug || '').trim();
      const { data: plan, error: pErr } = await supabase.from('plans').select('*').eq('slug', slug).maybeSingle();
      if (pErr) throw pErr;
      if (!plan) return res.status(400).json({ error: 'Unknown plan.' });
      if (slug !== 'free') return res.status(402).json({ error: 'Paid plans start only after the owner verifies an Easypaisa payment request. A screenshot is not a confirmation.' });
      const profile = await ensureProfile(user);
      const { error: uErr } = await supabase.from('profiles').update({ plan: slug }).eq('user_id', user.id);
      if (uErr) throw uErr;
      const { data: sub, error: sErr } = await supabase.from('subscriptions').insert({
        user_id: user.id,
        plan_slug: slug,
        status: 'active',
        note: 'Recorded without a payment processor. No card was charged.',
        started_at: new Date().toISOString(),
      }).select().single();
      if (sErr) throw sErr;
      await supabase.from('notifications').insert({
        user_id: user.id,
        title: `Plan set to ${plan.name}`,
        body: 'Usage limits updated. Checkout is not connected, so this was not billed.',
        read: false,
        href: '/plans',
        created_at: new Date().toISOString(),
      });
      return res.status(200).json({ ok: true, plan: slug, previous: profile.plan, subscription: sub });
    }
    if (req.method === 'PUT') {
      const profile = await ensureProfile(user);
      const { isOwnerAccount } = await import('./auth-util.js');
      if (!isOwnerAccount(user, profile)) return res.status(403).json({ error: 'Only the owner can edit plans.' });
      const slug = String(req.body?.slug || '').trim();
      if (!slug) return res.status(400).json({ error: 'Missing plan.' });
      const planPatch = {};
      if (typeof req.body?.name === 'string') planPatch.name = req.body.name.slice(0, 40);
      if (req.body?.price_monthly !== undefined) planPatch.price_monthly = Number(req.body.price_monthly) || 0;
      if (typeof req.body?.blurb === 'string') planPatch.blurb = req.body.blurb.slice(0, 180);
      if (Array.isArray(req.body?.features)) planPatch.features = req.body.features.map((item) => String(item).slice(0, 80)).slice(0, 8);
      if (Object.keys(planPatch).length) {
        const { error } = await supabase.from('plans').update(planPatch).eq('slug', slug);
        if (error) throw error;
      }
      const control = {
        slug,
        daily_limit: Number(req.body?.daily_limit) || 40,
        enabled: req.body?.enabled !== false,
        duration_days: Number(req.body?.duration_days) || 0,
        updated_at: new Date().toISOString(),
      };
      const { data: existing } = await supabase.from('plan_controls').select('id').eq('slug', slug).maybeSingle();
      const write = existing
        ? supabase.from('plan_controls').update(control).eq('slug', slug)
        : supabase.from('plan_controls').insert(control);
      const { error: cErr } = await write;
      if (cErr) throw cErr;
      await supabase.from('audit_logs').insert({ actor_id: user.id, action: 'plan_updated', detail: slug, created_at: new Date().toISOString() });
      return res.status(200).json({ ok: true, slug });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Plans failed' });
  }
}

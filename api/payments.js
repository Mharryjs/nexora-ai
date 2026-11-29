import supabase from './db-client.js';
import { ensureProfile, isOwnerAccount, preflight, requireUser } from './auth-util.js';

async function audit(actorId, action, detail) {
  await supabase.from('audit_logs').insert({
    actor_id: actorId,
    action,
    detail: String(detail || '').slice(0, 500),
    created_at: new Date().toISOString(),
  });
}

export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET' && req.query.merchant === '1') {
      const { data, error } = await supabase.from('merchant_accounts').select('provider, account_title, account_number, qr_url, instructions').eq('id', 1).maybeSingle();
      if (error) throw error;
      return res.status(200).json(data || { provider: 'easypaisa', account_title: '', account_number: '', qr_url: '', instructions: '' });
    }
    const user = await requireUser(req, res);
    if (!user) return;
    const profile = await ensureProfile(user);
    const owner = isOwnerAccount(user, profile);

    if (req.method === 'GET') {
      if (owner && req.query.admin === '1') {
        const [{ data: requests, error }, { data: logs }] = await Promise.all([
          supabase.from('payment_requests').select('*').order('created_at', { ascending: false }).limit(100),
          supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(30),
        ]);
        if (error) throw error;
        const verified = (requests || []).filter((row) => row.status === 'approved');
        const total = verified.reduce((sum, row) => sum + Number(row.amount || 0), 0);
        return res.status(200).json({ requests: requests || [], logs: logs || [], verifiedCount: verified.length, verifiedTotal: total });
      }
      const { data, error } = await supabase.from('payment_requests').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      const planSlug = String(req.body?.plan_slug || '').trim();
      const reference = String(req.body?.reference || '').trim();
      const screenshot = String(req.body?.screenshot_url || '').trim();
      if (!planSlug || planSlug === 'free') return res.status(400).json({ error: 'Choose a paid plan.' });
      if (reference.length < 4) return res.status(400).json({ error: 'Enter the Easypaisa reference number.' });
      if (!screenshot) return res.status(400).json({ error: 'Upload the payment screenshot.' });
      const { data: plan } = await supabase.from('plans').select('*').eq('slug', planSlug).maybeSingle();
      const { data: control } = await supabase.from('plan_controls').select('enabled').eq('slug', planSlug).maybeSingle();
      if (!plan || control?.enabled === false) return res.status(400).json({ error: 'That plan is not available.' });
      const { data, error } = await supabase.from('payment_requests').insert({
        user_id: user.id,
        email: user.email || profile.email,
        plan_slug: planSlug,
        amount: plan.price_monthly,
        reference: reference.slice(0, 64),
        screenshot_url: screenshot.slice(0, 500),
        status: 'pending',
        created_at: new Date().toISOString(),
      }).select().single();
      if (error) throw error;
      await supabase.from('notifications').insert({
        user_id: user.id,
        title: 'Payment request received',
        body: 'Status is Pending. A screenshot is not a confirmed payment. The plan starts only after the owner verifies it.',
        read: false,
        href: '/plans',
        created_at: new Date().toISOString(),
      });
      await audit(user.id, 'payment_submitted', `${planSlug} ref ${reference.slice(0, 12)}`);
      return res.status(201).json({ ...data, confirmed: false });
    }

    if (req.method === 'PUT') {
      if (!owner) return res.status(403).json({ error: 'Only the owner can review payments or merchant details.' });
      if (req.body?.merchant) {
        const patch = {
          id: 1,
          provider: 'easypaisa',
          account_title: String(req.body.account_title || '').slice(0, 80),
          account_number: String(req.body.account_number || '').slice(0, 32),
          qr_url: String(req.body.qr_url || '').slice(0, 500),
          instructions: String(req.body.instructions || '').slice(0, 500),
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabase.from('merchant_accounts').upsert(patch);
        if (error) throw error;
        await audit(user.id, 'merchant_updated', patch.account_number ? 'account updated' : 'details updated');
        return res.status(200).json(patch);
      }
      const id = req.body?.id;
      const status = req.body?.status;
      if (!id || !['approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Choose approve or reject.' });
      const { data: request, error: readErr } = await supabase.from('payment_requests').select('*').eq('id', id).maybeSingle();
      if (readErr) throw readErr;
      if (!request) return res.status(404).json({ error: 'Payment request not found.' });
      if (request.status !== 'pending') return res.status(400).json({ error: 'This request was already reviewed.' });
      const reviewedAt = new Date().toISOString();
      const { error } = await supabase.from('payment_requests').update({
        status,
        review_note: String(req.body?.review_note || '').slice(0, 240),
        reviewed_by: user.id,
        reviewed_at: reviewedAt,
      }).eq('id', id);
      if (error) throw error;
      if (status === 'approved') {
        const { data: control } = await supabase.from('plan_controls').select('duration_days').eq('slug', request.plan_slug).maybeSingle();
        const days = Number(control?.duration_days) || 30;
        const expires = new Date(Date.now() + days * 86400000).toISOString();
        await supabase.from('profiles').update({ plan: request.plan_slug }).eq('user_id', request.user_id);
        await supabase.from('account_flags').upsert({
          user_id: request.user_id,
          suspended: false,
          plan_expires_at: expires,
          updated_at: reviewedAt,
        });
        await supabase.from('subscriptions').insert({
          user_id: request.user_id,
          plan_slug: request.plan_slug,
          status: 'active',
          note: `Approved after owner review. Reference ${request.reference}. Not auto-approved from the screenshot.`,
          started_at: reviewedAt,
        });
      }
      await supabase.from('notifications').insert({
        user_id: request.user_id,
        title: status === 'approved' ? 'Payment verified' : 'Payment request rejected',
        body: status === 'approved'
          ? `Your ${request.plan_slug} plan is active after owner verification.`
          : 'The screenshot was not treated as a successful payment. You can submit another request.',
        read: false,
        href: '/plans',
        created_at: reviewedAt,
      });
      await audit(user.id, `payment_${status}`, `request ${id}`);
      return res.status(200).json({ ok: true, status, confirmed: status === 'approved' });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Payments failed' });
  }
}

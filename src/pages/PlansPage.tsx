import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { api, authHeaders } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import type { Plan } from '../types';

export default function PlansPage() {
  const { refresh, profile } = useWorkspace();
  const { push } = useToast();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [current, setCurrent] = useState(profile?.plan || 'free');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const load = () => api<{ plans: Plan[]; current: string }>('/api/plans')
      .then((data) => { setPlans(data.plans || []); setCurrent(data.current); setError(''); })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener('focus', load);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', load); };
  }, []);

  const [payPlan, setPayPlan] = useState<Plan | null>(null);
  const [reference, setReference] = useState('');
  const [shot, setShot] = useState('');
  const [merchant, setMerchant] = useState<{ account_title?: string; account_number?: string; qr_url?: string; instructions?: string } | null>(null);

  useEffect(() => {
    fetch('/api/payments?merchant=1').then((r) => r.json()).then(setMerchant).catch(() => setMerchant(null));
  }, []);

  async function choose(slug: string) {
    if (slug !== 'free') {
      const plan = plans.find((item) => item.slug === slug);
      if (plan) setPayPlan(plan);
      return;
    }
    setBusy(slug);
    try {
      await api('/api/plans', { method: 'POST', body: JSON.stringify({ slug }) });
      setCurrent(slug);
      await refresh();
      push('Moved to Free. No charge was made.');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not change plan', 'err');
    } finally {
      setBusy('');
    }
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payPlan) return;
    if (reference.trim().length < 4) { push('Enter the Easypaisa reference.', 'err'); return; }
    if (!shot) { push('Upload the payment screenshot.', 'err'); return; }
    setBusy(payPlan.slug);
    try {
      await api('/api/payments', { method: 'POST', body: JSON.stringify({ plan_slug: payPlan.slug, reference, screenshot_url: shot }) });
      push('Request submitted. Status is Pending. The screenshot is not a confirmed payment.');
      setPayPlan(null);
      setReference('');
      setShot('');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not submit payment', 'err');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Plans</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-white/45">Paid plans start only after the owner verifies an Easypaisa payment. Uploading a screenshot does not confirm the payment.</p>
        {loading && <p className="mt-8 text-sm text-white/40">Loading plans…</p>}
        {error && <p className="mt-8 text-sm text-rose-300">{error}</p>}
        <div className="mt-6 grid gap-3 lg:grid-cols-3">
          {plans.map((plan) => {
            const active = current === plan.slug;
            const features = Array.isArray(plan.features) ? plan.features : [];
            return (
              <article key={plan.slug} className={`rounded-3xl border p-5 ${plan.highlighted ? 'border-transparent bg-gradient-to-b from-cyan-300/15 to-violet-400/10' : 'border-white/8 bg-[#1a1a22]'}`}>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl">{plan.name}</h2>
                  {active && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-black">Current</span>}
                </div>
                <p className="mt-2 text-sm text-white/50">{plan.blurb}</p>
                <p className="mt-4 font-display text-3xl tracking-tight">${Number(plan.price_monthly)}<span className="text-sm text-white/40">/mo</span></p>
                <ul className="mt-4 space-y-2 text-sm text-white/75">
                  {features.map((f) => <li key={f} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-cyan-200" />{f}</li>)}
                </ul>
                <button disabled={active || busy === plan.slug} onClick={() => choose(plan.slug)} className="mt-5 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm text-black disabled:opacity-50">
                  {busy === plan.slug && <Loader2 size={14} className="animate-spin" />}
                  {active ? 'Current plan' : plan.slug === 'free' ? 'Use Free' : 'Pay with Easypaisa'}
                </button>
              </article>
            );
          })}
        </div>
        {payPlan && (
          <form onSubmit={submitPayment} className="mt-6 rounded-3xl border border-white/10 bg-[#1a1a22] p-5">
            <h2 className="font-display text-xl">Easypaisa request · {payPlan.name}</h2>
            <p className="mt-1 text-sm text-white/45">{merchant?.instructions || 'Submit a reference and screenshot. Status stays Pending until the owner verifies it.'}</p>
            <div className="mt-4 grid gap-4 md:grid-cols-[180px_1fr]">
              {merchant?.qr_url ? <img src={merchant.qr_url} alt="Easypaisa QR" className="h-40 w-40 rounded-2xl object-cover" /> : <div className="grid h-40 w-40 place-items-center rounded-2xl border border-dashed border-white/15 text-xs text-white/35">QR not uploaded yet</div>}
              <div className="text-sm text-white/70">
                <p>Account title: {merchant?.account_title || 'Not set by the owner'}</p>
                <p>Account number: {merchant?.account_number || 'Not set'}</p>
                <p className="mt-2">Amount: ${Number(payPlan.price_monthly)}</p>
              </div>
            </div>
            <label className="mt-4 block text-xs text-white/45">Payment reference<input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white" /></label>
            <label className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-xl border border-white/10 px-3 text-sm">Upload screenshot
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const base64 = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
                  reader.onerror = () => reject(new Error('Could not read the image'));
                  reader.readAsDataURL(file);
                });
                const headers = await authHeaders();
                const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ fileName: file.name, fileBase64: base64, contentType: file.type }) });
                const data = await res.json();
                if (!res.ok) { push(data.error || 'Upload failed', 'err'); return; }
                setShot(data.url);
              }} />
            </label>
            {shot && <p className="mt-2 text-xs text-cyan-100">Screenshot attached. This does not mean the payment is approved.</p>}
            <div className="mt-4 flex gap-2">
              <button className="h-10 rounded-xl bg-white px-4 text-sm text-black" disabled={busy === payPlan.slug}>{busy === payPlan.slug ? 'Submitting…' : 'Submit payment request'}</button>
              <button type="button" className="h-10 rounded-xl border border-white/10 px-4 text-sm" onClick={() => setPayPlan(null)}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';
import { authHeaders } from '../lib/api';

type Content = {
  website_title: string;
  creator_name: string;
  about: string;
  mission: string;
  vision: string;
  contact_email: string;
  homepage_intro: string;
  logo_url: string | null;
};
type Plan = { slug: string; name: string; price_monthly: number; blurb: string; features: string[] };

export default function OfficialPage() {
  const [content, setContent] = useState<Content | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [install, setInstall] = useState<'ready' | 'installed' | 'unsupported'>('unsupported');
  const [prompt, setPrompt] = useState<BeforeInstallPrompt | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'NEXORA AI Official';
    fetch('/api/website').then((r) => r.json()).then(setContent).catch(() => setError('Could not load the official site.'));
    fetch('/api/plans?public=1').then((r) => r.json()).then((d) => setPlans(d.plans || [])).catch(() => setPlans([]));
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    if (standalone) setInstall('installed');
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as BeforeInstallPrompt);
      setInstall('ready');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  async function installApp() {
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') setInstall('installed');
    setPrompt(null);
  }

  const creator = content?.creator_name?.trim() || 'Not set yet';
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#0e0e12] text-white">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2"><Logo size={36} /><span className="font-display text-lg">NEXORA AI Official</span></div>
        <Link to="/chat" className="rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80">Launch app</Link>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16">
        {error && <p className="mb-4 text-sm text-rose-300">{error}</p>}
        <section className="py-10">
          <p className="text-xs uppercase tracking-[0.16em] text-white/35">Official website</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl tracking-tight sm:text-5xl">{content?.homepage_intro || 'A private AI workspace.'}</h1>
          <div className="mt-6 flex flex-wrap gap-2">
            {install === 'ready' && <button onClick={installApp} className="h-11 rounded-xl bg-white px-4 text-sm text-black">Install NEXORA AI</button>}
            {install === 'installed' && <span className="rounded-xl border border-white/10 px-4 py-2 text-sm">Installed on this device</span>}
            {install === 'unsupported' && <p className="max-w-xl text-sm text-white/50">This browser did not offer installation. On desktop Chrome or Edge, use the install icon in the address bar. On iPhone, open Share and choose Add to Home Screen. This is a web app, not an App Store or Play Store listing.</p>}
            <Link to="/login" className="inline-flex h-11 items-center rounded-xl border border-white/10 px-4 text-sm">Sign in</Link>
          </div>
        </section>
        <section className="grid gap-4 md:grid-cols-3">
          <Card title="About" body={content?.about || 'Loading…'} />
          <Card title="Mission" body={content?.mission || ''} />
          <Card title="Vision" body={content?.vision || ''} />
        </section>
        <section className="mt-8 rounded-3xl border border-white/8 bg-[#15151b] p-5">
          <p className="text-xs uppercase tracking-[0.14em] text-white/35">Created by</p>
          <h2 className="mt-2 font-display text-2xl">{creator}</h2>
          {!content?.creator_name && <p className="mt-1 text-sm text-white/40">The owner has not entered a display name yet.</p>}
        </section>
        <SiteChat signedIn={Boolean(user)} />
        <section className="mt-8">
          <h2 className="font-display text-2xl">What it can do</h2>
          <ul className="mt-3 grid gap-2 text-sm text-white/70 sm:grid-cols-2">
            <li>Private chats saved to your account</li>
            <li>English and Roman Urdu conversation style</li>
            <li>Files, folders, and a library</li>
            <li>Voice input in supported browsers</li>
          </ul>
        </section>
        <section className="mt-8">
          <h2 className="font-display text-2xl">Plans</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {plans.map((plan) => (
              <article key={plan.slug} className="rounded-2xl border border-white/8 bg-[#15151b] p-4">
                <h3 className="font-display text-xl">{plan.name}</h3>
                <p className="mt-1 text-2xl">${Number(plan.price_monthly)}<span className="text-sm text-white/40">/mo</span></p>
                <p className="mt-2 text-sm text-white/45">{plan.blurb}</p>
              </article>
            ))}
            {plans.length === 0 && <p className="text-sm text-white/40">Plans could not be loaded.</p>}
          </div>
        </section>
        <section className="mt-8 grid gap-4 md:grid-cols-2">
          <Card title="FAQ" body="Install is a browser feature, not a store download. Paid plans stay pending until the owner verifies payment. Gemini answers only when a server key is configured." />
          <Card title="Contact" body={content?.contact_email ? `Email ${content.contact_email}` : 'No public contact email has been set yet.'} />
        </section>
        <section className="mt-8 grid gap-4 md:grid-cols-2 text-sm text-white/55">
          <Card title="Privacy" body="Chats are stored for the signed-in account. Analytics stores event type, coarse device, and measured session length. Conversation text is not copied into analytics." />
          <Card title="Terms" body="NEXORA AI is provided as a web app. Limits apply. A payment screenshot is a request, not proof that a payment succeeded. No company registration or certification is claimed here." />
        </section>
      </main>
      <footer className="border-t border-white/8 px-4 py-6 text-center text-xs text-white/35">
        <p className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(103,232,249,0.9)]" />Crafted by Swiftsite Studio</p>
        <p className="mt-1">NEXORA AI Official · Version 1.0 · Web app, not a store listing</p>
      </footer>
    </div>
  );
}

function SiteChat({ signedIn }: { signedIn: boolean }) {
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    setReply('');
    try {
      const headers = await authHeaders();
      const created = await fetch('/api/conversations', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ title: text.slice(0, 52) }) });
      const convo = await created.json();
      if (!created.ok) throw new Error(convo.error || 'Could not start chat');
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 30000);
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ conversationId: convo.id, content: text }), signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok || !(res.headers.get('content-type') || '').includes('text/event-stream')) {
        const data = await res.json().catch(() => ({ error: 'Chat failed' }));
        throw new Error(data.error || 'Chat failed');
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error('Streaming is not available.');
      const decoder = new TextDecoder();
      let buf = '';
      let acc = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim().startsWith('data:')) continue;
          const payload = JSON.parse(line.trim().slice(5)) as { token?: string; error?: string };
          if (payload.error) throw new Error(payload.error);
          if (payload.token) { acc += payload.token; setReply(acc); }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chat failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-8 rounded-3xl border border-white/8 bg-[#15151b] p-5">
      <h2 className="font-display text-2xl">Chat with NEXORA AI</h2>
      <p className="mt-1 text-sm text-white/45">Same account and private history as the app. Gemini answers when the server key is set. Without that key, NEXORA Core answers and is not labeled as Gemini.</p>
      {!signedIn ? <Link to="/login" className="mt-4 inline-flex h-10 items-center rounded-xl border border-white/15 px-4 text-sm">Sign in to chat</Link> : (
        <form onSubmit={ask} className="mt-4">
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask anything" className="h-24 w-full rounded-2xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" />
          <button disabled={busy} className="mt-2 h-10 rounded-xl bg-white px-4 text-sm text-black disabled:opacity-50">{busy ? 'Thinking…' : 'Send'}</button>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
      {reply && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white/80">{reply}</p>}
    </section>
  );
}

function Card({ title, body }: { title: string; body: string }) {
  return <article className="rounded-2xl border border-white/8 bg-[#15151b] p-4"><h2 className="font-display text-lg">{title}</h2><p className="mt-2 text-sm leading-6 text-white/60">{body}</p></article>;
}

type BeforeInstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

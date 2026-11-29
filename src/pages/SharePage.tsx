import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Logo from '../components/Logo';
import Markdown from '../components/Markdown';
import { useAuth } from '../contexts/AuthContext';
import { api, authHeaders } from '../lib/api';
import { useToast } from '../contexts/ToastContext';

type Shared = { title: string; created_at: string; messages: { id: number; role: string; content: string; provider?: string }[] };

export default function SharePage() {
  const { token } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<Shared | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/share?token=${encodeURIComponent(token || '')}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Not found');
        setData(json);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  async function fork() {
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ action: 'fork', token }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not continue');
      navigate(`/c/${json.id}`);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not continue', 'err');
    }
  }

  return (
    <div className="h-app overflow-y-auto bg-[#15151b] text-white">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link to="/" className="flex items-center gap-2"><Logo size={28} /><span className="font-display">NEXORA AI</span></Link>
        {user ? <button onClick={fork} className="rounded-full bg-white px-3 py-1.5 text-sm text-black">Continue in my workspace</button> : <Link to="/login" className="rounded-full bg-white px-3 py-1.5 text-sm text-black">Sign in</Link>}
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16">
        {loading && <p className="text-sm text-white/40">Loading shared chat…</p>}
        {error && <p className="text-sm text-rose-300">{error}</p>}
        {data && (
          <>
            <h1 className="font-display text-2xl tracking-tight">{data.title}</h1>
            <p className="mt-1 text-xs text-white/35">Shared read-only conversation</p>
            <div className="mt-6 space-y-5">
              {data.messages.map((m) => (
                <div key={m.id} className={m.role === 'user' ? 'ml-auto max-w-[85%] rounded-2xl bg-white/[0.05] px-4 py-3 text-sm' : ''}>
                  {m.role === 'assistant' ? <Markdown text={m.content} /> : <p className="whitespace-pre-wrap">{m.content}</p>}
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

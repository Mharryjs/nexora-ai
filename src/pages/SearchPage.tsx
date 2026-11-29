import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../lib/api';

type Hits = {
  conversations: { id: number; title: string; updated_at: string }[];
  messages: { id: number; conversation_id: number; role: string; content: string }[];
  library: { id: number; title: string; kind: string; content: string }[];
};

export default function SearchPage() {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hits | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const query = q.trim();
    if (!query) { setHits(null); return; }
    setLoading(true);
    const t = window.setTimeout(() => {
      api<Hits>(`/api/search?q=${encodeURIComponent(query)}`)
        .then((data) => { setHits(data); setError(''); })
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoading(false));
    }, 220);
    return () => window.clearTimeout(t);
  }, [q]);

  const empty = hits && !hits.conversations.length && !hits.messages.length && !hits.library.length;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Search</h1>
        <p className="mt-1 text-sm text-white/45">Conversations, messages, and library notes.</p>
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-[#101014] px-3">
          <Search size={16} className="text-white/40" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try a title, a phrase, a saved prompt" className="h-12 flex-1 bg-transparent text-sm outline-none" />
        </div>
        {loading && <p className="mt-6 text-sm text-white/40">Searching…</p>}
        {error && <p className="mt-6 text-sm text-rose-300">{error}</p>}
        {!q.trim() && <p className="mt-10 text-center text-sm text-white/35">Start typing. Nothing is searched until you do.</p>}
        {empty && <p className="mt-10 text-center text-sm text-white/35">No matches for “{q.trim()}”.</p>}
        {hits && hits.conversations.length > 0 && (
          <Section title="Conversations">
            {hits.conversations.map((c) => (
              <button key={c.id} onClick={() => navigate(`/c/${c.id}`)} className="block w-full rounded-2xl border border-white/8 bg-[#1a1a22] px-4 py-3 text-left hover:border-white/15">
                <span className="text-sm text-white">{c.title}</span>
              </button>
            ))}
          </Section>
        )}
        {hits && hits.messages.length > 0 && (
          <Section title="Messages">
            {hits.messages.map((m) => (
              <button key={m.id} onClick={() => navigate(`/c/${m.conversation_id}`)} className="block w-full rounded-2xl border border-white/8 bg-[#1a1a22] px-4 py-3 text-left hover:border-white/15">
                <span className="text-[11px] uppercase tracking-wider text-white/35">{m.role}</span>
                <span className="mt-1 line-clamp-3 block text-sm text-white/80">{m.content}</span>
              </button>
            ))}
          </Section>
        )}
        {hits && hits.library.length > 0 && (
          <Section title="Library">
            {hits.library.map((item) => (
              <button key={item.id} onClick={() => navigate('/library')} className="block w-full rounded-2xl border border-white/8 bg-[#1a1a22] px-4 py-3 text-left hover:border-white/15">
                <span className="text-sm text-white">{item.title}</span>
                <span className="mt-1 line-clamp-2 block text-xs text-white/40">{item.content}</span>
              </button>
            ))}
          </Section>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[11px] uppercase tracking-[0.14em] text-white/35">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

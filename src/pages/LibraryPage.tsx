import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import type { LibraryItem } from '../types';

export default function LibraryPage() {
  const { push } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [kind, setKind] = useState('prompt');
  const [formError, setFormError] = useState('');

  function load() {
    api<LibraryItem[]>('/api/library')
      .then((rows) => { setItems(rows); setError(''); })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setFormError('Title and content are required.');
      return;
    }
    setFormError('');
    try {
      await api('/api/library', { method: 'POST', body: JSON.stringify({ title, content, kind }) });
      setTitle('');
      setContent('');
      push('Saved to library');
      load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not save', 'err');
    }
  }

  const shown = items.filter((item) => filter === 'all' || item.kind === filter || (filter === 'starred' && item.starred));

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Library</h1>
        <p className="mt-1 text-sm text-white/45">Prompts, notes, and replies you want to keep.</p>
        <form onSubmit={create} className="mt-5 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
          <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="h-10 rounded-xl border border-white/10 bg-black/25 px-3 text-sm outline-none" />
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-xl border border-white/10 bg-black/25 px-3 text-sm outline-none">
              <option value="prompt">Prompt</option>
              <option value="note">Note</option>
              <option value="snippet">Snippet</option>
            </select>
          </div>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="What should NEXORA remember?" className="mt-2 h-24 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm outline-none" />
          {formError && <p className="mt-1 text-xs text-rose-300">{formError}</p>}
          <button className="mt-3 h-9 rounded-xl bg-white px-3 text-sm text-black">Save</button>
        </form>
        <div className="mt-5 flex flex-wrap gap-2">
          {['all', 'starred', 'prompt', 'note', 'snippet'].map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-xs capitalize ${filter === f ? 'bg-white text-black' : 'bg-white/5 text-white/60'}`}>{f}</button>
          ))}
        </div>
        {loading && <p className="mt-6 text-sm text-white/40">Loading library…</p>}
        {error && <p className="mt-6 text-sm text-rose-300">{error}</p>}
        {!loading && shown.length === 0 && <p className="mt-10 text-center text-sm text-white/35">Nothing in this view yet. Save a note, or star a reply from chat.</p>}
        <div className="mt-4 grid gap-3">
          {shown.map((item) => (
            <article key={item.id} className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm text-white">{item.title}</h2>
                  <p className="mt-1 text-[11px] uppercase tracking-wider text-white/35">{item.kind}</p>
                </div>
                <div className="flex gap-1">
                  <button aria-label="Star" className="rounded-lg p-1.5 text-white/50 hover:bg-white/5" onClick={() => api('/api/library', { method: 'PUT', body: JSON.stringify({ id: item.id, starred: !item.starred }) }).then(load)}>
                    <Star size={15} className={item.starred ? 'fill-amber-200 text-amber-200' : ''} />
                  </button>
                  <button aria-label="Delete" className="rounded-lg p-1.5 text-white/50 hover:bg-white/5" onClick={() => api(`/api/library?id=${item.id}`, { method: 'DELETE' }).then(() => { push('Removed'); load(); })}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-white/65">{item.content}</p>
              <button className="mt-3 text-sm text-cyan-200/80" onClick={() => navigate('/', { state: { prefill: item.content } })}>Use in chat</button>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

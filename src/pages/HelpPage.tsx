import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';

const FAQ = [
  { q: 'How do I send a message?', a: 'Enter sends. Shift+Enter adds a line. The composer grows with the text.' },
  { q: 'Where do chats live?', a: 'In your account, in Postgres, not in the browser. Search, folders, and the library read the same store.' },
  { q: 'Which model answers?', a: 'Gemini 3.8 Flash answers when GEMINI_API_KEY is set and the Admin connection test passes. Without that key, NEXORA Core answers. The key is never in the browser.' },
  { q: 'Can I talk to it?', a: 'Voice input uses the browser speech recognizer. Read aloud uses speech synthesis. Both depend on the browser, not a paid voice API.' },
  { q: 'What can I upload?', a: 'Images, PDFs, and text files under 3.5 MB. Gemini reads images when the server key is connected. Text files are extracted either way.' },
];

type Ticket = { id: number; subject: string; body: string; status: string; created_at: string };

export default function HelpPage() {
  const { push } = useToast();
  const [open, setOpen] = useState(0);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [tickets, setTickets] = useState<Ticket[]>([]);

  function load() {
    api<Ticket[]>('/api/support').then(setTickets).catch(() => {});
  }
  useEffect(() => { load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) { setError('Subject and message are required.'); return; }
    setError('');
    try {
      await api('/api/support', { method: 'POST', body: JSON.stringify({ subject, body }) });
      setSubject('');
      setBody('');
      push('Ticket filed');
      load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not file ticket', 'err');
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Help</h1>
        <p className="mt-1 text-sm text-white/45">Shortcuts, answers, and a ticket if you are stuck.</p>
        <div className="mt-5 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {[['⌘/Ctrl K', 'Search'], ['Enter', 'Send'], ['Shift+Enter', 'New line'], ['Esc', 'Close menus']].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-white/8 bg-[#1a1a22] px-3 py-3">
              <div className="text-white">{k}</div>
              <div className="text-xs text-white/40">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-6 divide-y divide-white/8 rounded-2xl border border-white/8">
          {FAQ.map((item, i) => (
            <button key={item.q} className="block w-full px-4 py-3 text-left" onClick={() => setOpen(open === i ? -1 : i)}>
              <span className="text-sm text-white">{item.q}</span>
              {open === i && <span className="mt-1 block text-sm leading-6 text-white/50">{item.a}</span>}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="mt-6 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
          <h2 className="text-sm text-white">Contact</h2>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="mt-3 h-10 w-full rounded-xl border border-white/10 bg-black/25 px-3 text-sm outline-none" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="What happened?" className="mt-2 h-24 w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm outline-none" />
          {error && <p className="mt-1 text-xs text-rose-300">{error}</p>}
          <button className="mt-3 h-9 rounded-xl bg-white px-3 text-sm text-black">File ticket</button>
        </form>
        <ul className="mt-4 space-y-2">
          {tickets.map((t) => (
            <li key={t.id} className="rounded-xl border border-white/8 px-3 py-2 text-sm">
              <span className="text-white">{t.subject}</span>
              <span className="ml-2 text-xs text-white/35">{t.status}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

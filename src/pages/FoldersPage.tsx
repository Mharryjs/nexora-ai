import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FolderPlus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { useWorkspace } from '../contexts/WorkspaceContext';

const COLORS = ['#3ee0d0', '#7aa6ff', '#c084fc', '#f0b429', '#f07178'];

export default function FoldersPage() {
  const { id } = useParams();
  const { folders, conversations, refresh, loading } = useWorkspace();
  const { push } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState('');
  const active = folders.find((f) => String(f.id) === id);
  const visible = conversations.filter((c) => id ? String(c.folder_id) === id : true);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError('Name the folder.'); return; }
    setError('');
    try {
      await api('/api/folders', { method: 'POST', body: JSON.stringify({ name, color }) });
      setName('');
      push('Folder created');
      await refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not create folder', 'err');
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">{active ? active.name : 'Folders'}</h1>
        <p className="mt-1 text-sm text-white/45">Group chats so the sidebar stays readable.</p>
        <form onSubmit={create} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New folder" className="h-10 flex-1 rounded-xl border border-white/10 bg-[#1a1a22] px-3 text-sm outline-none" />
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} className="h-6 w-6 rounded-full" style={{ background: c, outline: color === c ? '2px solid white' : 'none', outlineOffset: 2 }} aria-label={c} />
            ))}
          </div>
          <button className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-sm text-black"><FolderPlus size={15} /> Create</button>
        </form>
        {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
        {loading && <p className="mt-6 text-sm text-white/40">Loading folders…</p>}
        {!id && (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {folders.map((f) => {
              const count = conversations.filter((c) => c.folder_id === f.id).length;
              return (
                <article key={f.id} className="rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
                  <button className="text-left" onClick={() => navigate(`/folders/${f.id}`)}>
                    <span className="inline-flex items-center gap-2 text-white"><span className="h-2 w-2 rounded-full" style={{ background: f.color || '#7aa6ff' }} />{f.name}</span>
                    <span className="mt-1 block text-xs text-white/40">{count} conversation{count === 1 ? '' : 's'}</span>
                  </button>
                  <button className="mt-3 text-xs text-white/40 hover:text-rose-200" onClick={async () => {
                    await api(`/api/folders?id=${f.id}`, { method: 'DELETE' });
                    push('Folder removed');
                    await refresh();
                  }}>Delete folder</button>
                </article>
              );
            })}
            {!loading && folders.length === 0 && <p className="text-sm text-white/35">No folders yet.</p>}
          </div>
        )}
        <div className="mt-6 space-y-2">
          {(id ? visible : []).map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-2xl border border-white/8 bg-[#1a1a22] px-3 py-3">
              <button className="min-w-0 flex-1 text-left text-sm" onClick={() => navigate(`/c/${c.id}`)}>{c.title}</button>
              <select className="rounded-lg bg-black/30 px-2 py-1 text-xs" value={c.folder_id || ''} onChange={async (e) => {
                await api('/api/conversations', { method: 'PUT', body: JSON.stringify({ id: c.id, folder_id: e.target.value ? Number(e.target.value) : null }) });
                await refresh();
              }}>
                <option value="">No folder</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <button aria-label="Delete chat" onClick={async () => {
                await api(`/api/conversations?id=${c.id}`, { method: 'DELETE' });
                push('Conversation deleted');
                await refresh();
              }}><Trash2 size={14} className="text-white/40" /></button>
            </div>
          ))}
          {id && visible.length === 0 && <p className="text-sm text-white/35">This folder is empty. Move a chat here from any conversation list.</p>}
        </div>
        {!id && conversations.length > 0 && (
          <section className="mt-8">
            <h2 className="text-sm text-white/60">Move a chat</h2>
            <div className="mt-2 space-y-2">
              {conversations.slice(0, 12).map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-xl px-1 py-1">
                  <span className="min-w-0 flex-1 truncate text-sm text-white/75">{c.title}</span>
                  <select className="rounded-lg bg-[#1a1a22] px-2 py-1 text-xs" value={c.folder_id || ''} onChange={async (e) => {
                    await api('/api/conversations', { method: 'PUT', body: JSON.stringify({ id: c.id, folder_id: e.target.value ? Number(e.target.value) : null }) });
                    await refresh();
                    push('Moved');
                  }}>
                    <option value="">No folder</option>
                    {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

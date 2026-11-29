import { useEffect, useState } from 'react';
import { api, authHeaders } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { useWorkspace } from '../contexts/WorkspaceContext';

export default function ProfilePage() {
  const { profile, setProfile } = useWorkspace();
  const { push } = useToast();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setName(profile?.display_name || '');
    setBio(profile?.bio || '');
  }, [profile]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) { setError('Name needs at least 2 characters.'); return; }
    setError('');
    setBusy(true);
    try {
      const next = await api<typeof profile>('/api/profile', { method: 'PUT', body: JSON.stringify({ display_name: name.trim(), bio }) });
      if (next) setProfile(next);
      push('Profile updated');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not save', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    if (file.size > 3.5 * 1024 * 1024) { push('Image must be under 3.5 MB', 'err'); return; }
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(file);
    });
    const headers = await authHeaders();
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ fileName: file.name, fileBase64: base64, contentType: file.type }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    const next = await api<NonNullable<typeof profile>>('/api/profile', { method: 'PUT', body: JSON.stringify({ avatar_url: data.url }) });
    setProfile(next);
    push('Photo updated');
  }

  if (!profile) return <div className="p-8 text-sm text-white/40">Loading profile…</div>;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Profile</h1>
        <p className="mt-1 text-sm text-white/45">How you appear in the workspace.</p>
        <form onSubmit={save} className="mt-6 rounded-3xl border border-white/8 bg-[#1a1a22] p-5">
          <div className="flex items-center gap-4">
            {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-16 w-16 rounded-full object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-violet-400 text-lg font-semibold text-black">{profile.display_name.slice(0, 1)}</span>}
            <label className="cursor-pointer rounded-xl border border-white/10 px-3 py-2 text-sm hover:bg-white/[0.04]">
              Change photo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload(file).catch((err: Error) => push(err.message, 'err'));
              }} />
            </label>
          </div>
          <label className="mt-5 block text-xs text-white/40">Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
          {error && <p className="mt-1 text-xs text-rose-300">{error}</p>}
          <label className="mt-3 block text-xs text-white/40">Bio</label>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} className="mt-1 h-24 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" maxLength={500} />
          <p className="mt-3 text-xs text-white/35">Email · {profile.email}</p>
          <p className="text-xs text-white/35">Plan · {profile.plan} · Role · {profile.role}</p>
          <button disabled={busy} className="mt-4 h-10 rounded-xl bg-white px-4 text-sm text-black disabled:opacity-50">{busy ? 'Saving…' : 'Save profile'}</button>
        </form>
      </div>
    </div>
  );
}

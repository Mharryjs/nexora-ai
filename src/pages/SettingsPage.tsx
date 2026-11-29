import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { useWorkspace } from '../contexts/WorkspaceContext';

type Row = {
  default_model: string;
  speed_mode: boolean;
  voice_out: boolean;
  enter_to_send: boolean;
  show_timestamps: boolean;
  geminiConfigured?: boolean;
};

export default function SettingsPage() {
  const { settings, setSettings, refresh } = useWorkspace();
  const { push } = useToast();
  const [form, setForm] = useState<Row | null>(null);
  const [health, setHealth] = useState<{ configured?: boolean; openaiConfigured?: boolean; mode?: string; status?: string; model?: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (settings) setForm({
      default_model: settings.default_model,
      speed_mode: settings.speed_mode,
      voice_out: settings.voice_out,
      enter_to_send: settings.enter_to_send,
      show_timestamps: settings.show_timestamps,
      geminiConfigured: settings.geminiConfigured,
    });
  }, [settings]);

  useEffect(() => {
    fetch('/api/chat').then((r) => r.json()).then(setHealth).catch(() => setHealth(null));
  }, []);

  async function save(patch: Partial<Row>) {
    const next = { ...(form as Row), ...patch };
    setForm(next);
    try {
      const saved = await api<Row>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) });
      setSettings({ ...settings!, ...saved });
      push('Settings saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      refresh().catch(() => {});
    }
  }

  if (!form) return <div className="p-8 text-sm text-white/40">Loading settings…</div>;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-white/45">How NEXORA behaves in this workspace.</p>
        {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}

        <section className="mt-6 rounded-2xl border border-white/8 bg-[#1a1a22] p-4">
          <h2 className="text-sm text-white">API Configuration</h2>
          <p className="mt-1 text-sm leading-6 text-white/45">
            Default mode is free and needs no key. Replies use NEXORA Core on this server. Gemini or OpenAI is used only if that key is already in the server environment. Pasting OpenAI, Gemini, Anthropic, or Groq keys is not available here, and keys are not stored in the browser.
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="rounded-xl bg-cyan-300/10 px-3 py-2 text-cyan-100">Active: {health?.mode === 'gemini' ? 'Server Gemini' : health?.mode === 'openai' ? 'Server OpenAI' : 'Free mode — no API key'}</li>
            <li className="rounded-xl bg-white/[0.04] px-3 py-2 text-white/55">Gemini server key: {health?.configured ? 'present, not marked connected until a live test passes' : 'missing'}</li>
            <li className="rounded-xl bg-white/[0.04] px-3 py-2 text-white/55">OpenAI server key: {health?.openaiConfigured ? 'present' : 'missing'}</li>
            <li className="rounded-xl bg-white/[0.04] px-3 py-2 text-white/55">Anthropic and Groq: not connected</li>
          </ul>
          <label className="mt-3 block text-xs text-white/40">Default model</label>
          <select value={form.default_model} onChange={(e) => save({ default_model: e.target.value })} className="mt-1 h-10 rounded-xl border border-white/10 bg-black/30 px-3 text-sm">
            <option value="pro">Pro</option>
            <option value="fast">Fast</option>
            <option value="core">Core</option>
          </select>
        </section>

        <section className="mt-3 divide-y divide-white/6 rounded-2xl border border-white/8 bg-[#1a1a22]">
          <Toggle label="Speed mode" hint="Shorter replies, faster stream." checked={form.speed_mode} onChange={(v) => save({ speed_mode: v })} />
          <Toggle label="Read replies aloud" hint="Uses your browser's speech synthesis after a reply finishes." checked={form.voice_out} onChange={(v) => { if (!v) window.speechSynthesis?.cancel(); save({ voice_out: v }); }} />
          <VoicePicker />
          <Toggle label="Enter to send" hint="Shift+Enter always inserts a new line." checked={form.enter_to_send} onChange={(v) => save({ enter_to_send: v })} />
          <Toggle label="Show timestamps" hint="Keep time on recent chats in the sidebar." checked={form.show_timestamps} onChange={(v) => save({ show_timestamps: v })} />
        </section>

        <section className="mt-3 rounded-2xl border border-white/8 bg-[#1a1a22] p-4 text-sm leading-6 text-white/50">
          <h2 className="text-white">What needs external setup</h2>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Gemini replies and image understanding: set <code>GEMINI_API_KEY</code> on the server. Never put it in frontend code.</li>
            <li>Payments: no processor is connected. Plan changes are saved and update limits, but no card is charged.</li>
            <li>Invite email: links are copied. Mail delivery is not available.</li>
            <li>Third-party sync (Slack, Notion, GitHub): preferences are stored; live OAuth is not configured.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function VoicePicker() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [uri, setUri] = useState(() => localStorage.getItem('nexora-voice') || '');
  useEffect(() => {
    const load = () => setVoices(window.speechSynthesis?.getVoices() || []);
    load();
    window.speechSynthesis?.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', load);
  }, []);
  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex-1">
        <p className="text-sm text-white">Voice</p>
        <p className="text-xs text-white/40">Change the spoken voice, or stop it immediately.</p>
      </div>
      <select value={uri} onChange={(e) => { setUri(e.target.value); localStorage.setItem('nexora-voice', e.target.value); window.speechSynthesis?.cancel(); }} className="h-10 rounded-xl border border-white/10 bg-black/30 px-2 text-sm">
        <option value="">Browser default</option>
        {voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
      </select>
      <button type="button" className="h-10 rounded-xl border border-white/10 px-3 text-sm" onClick={() => window.speechSynthesis?.cancel()}>Stop voice</button>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center gap-4 px-4 py-3 text-left">
      <span className="flex-1">
        <span className="block text-sm text-white">{label}</span>
        <span className="block text-xs text-white/40">{hint}</span>
      </span>
      <span className={`relative h-5 w-9 rounded-full ${checked ? 'bg-white/85' : 'bg-white/15'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-[#15151b] transition ${checked ? 'left-4' : 'left-0.5 bg-white/70'}`} />
      </span>
    </button>
  );
}

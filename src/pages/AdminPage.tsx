import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mic, RotateCcw, Save, ShieldAlert, Volume2 } from 'lucide-react';
import { Mark } from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { DEFAULT_SYSTEM_INSTRUCTIONS, engineLabel, currentEngine, getGeminiKey, getSystemInstructions, saveGeminiKey, saveSystemInstructions, testGeminiKey } from '../lib/aiClient';
import { getVoiceSettings, listEnglishVoices, saveVoiceSettings, speak } from '../lib/voice';

export const OWNER_EMAIL = 'sswiftsite@gmail.com';

function Forbidden({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-[#07090e] px-6 text-center text-white">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full ambient-violet blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-72 w-72 rounded-full ambient-cyan blur-3xl" />
      <div className="relative">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border border-rose-300/25 bg-rose-500/10 shadow-[0_0_40px_rgba(244,63,94,0.25)]">
          <ShieldAlert size={34} className="text-rose-200" />
        </div>
        <h1 className="mt-6 font-display text-3xl tracking-tight">403 — Restricted Access</h1>
        <p className="mt-2 text-sm text-white/50">Owner Only. This console answers to <span className="text-white/80">{OWNER_EMAIL}</span>.</p>
        <div className="mt-7 flex items-center justify-center gap-3">
          <Link to="/chat" className="rounded-full bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-5 py-2.5 text-sm font-medium text-[#07090e]">Launch NEXORA AI</Link>
          {!signedIn && <Link to="/login" className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-white/80">Sign in</Link>}
        </div>
      </div>
    </div>
  );
}

function Card({ title, subtitle, icon: Icon, children }: { title: string; subtitle: string; icon: typeof KeyRound; children: React.ReactNode }) {
  return (
    <section className="glass rounded-[26px] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-[#00f2fe]/25 bg-[#00f2fe]/10 text-[#00f2fe]">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="font-display text-lg tracking-tight text-white">{title}</h2>
          <p className="mt-0.5 text-sm leading-5 text-white/45">{subtitle}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function OwnerConsole() {
  const { push } = useToast();
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; message: string }>(() => (
    getGeminiKey() ? { ok: true, message: 'Gemini 1.5 Flash key is saved in this browser.' } : { ok: false, message: 'No key yet — chat runs in Free Mode (Mistral, no key needed).' }
  ));

  const [instructions, setInstructions] = useState(() => getSystemInstructions());
  const [instructionsSaved, setInstructionsSaved] = useState(false);

  const [voiceURI, setVoiceURI] = useState(() => getVoiceSettings().voiceURI);
  const [pitch, setPitch] = useState(() => getVoiceSettings().pitch);
  const [rate, setRate] = useState(() => getVoiceSettings().rate);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    const load = () => setVoices(listEnglishVoices());
    load();
    if (window.speechSynthesis) window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', load);
  }, []);

  // Voice settings apply instantly (chat reads them on every speak call).
  useEffect(() => {
    saveVoiceSettings({ voiceURI, pitch, rate });
  }, [voiceURI, pitch, rate]);

  async function saveKey() {
    setSaving(true);
    const trimmed = keyInput.trim();
    saveGeminiKey(trimmed);
    if (!trimmed) {
      setKeyStatus({ ok: false, message: 'Key removed. Chat runs in Free Mode (Mistral, no key needed).' });
      push('API key cleared — Free Mode active');
      setSaving(false);
      return;
    }
    const result = await testGeminiKey(trimmed);
    setKeyStatus(result.ok
      ? { ok: true, message: `Connected. ${result.message}` }
      : { ok: false, message: `Saved, but the test failed: ${result.message} Chat falls back to Free Mode.` });
    push(result.ok ? 'Gemini key saved — Pro Mode active' : 'Key saved, but the connection test failed', result.ok ? 'ok' : 'err');
    setKeyInput('');
    setSaving(false);
  }

  function saveInstructions() {
    saveSystemInstructions(instructions.trim() || DEFAULT_SYSTEM_INSTRUCTIONS);
    setInstructionsSaved(true);
    window.setTimeout(() => setInstructionsSaved(false), 1600);
    push('System instructions saved — live chat uses them now');
  }

  const femaleFirst = useMemo(() => {
    const preferred = [/aria/i, /jenny/i, /google .*female/i, /zira/i, /samantha/i, /female/i];
    return [...voices].sort((a, b) => {
      const ra = preferred.findIndex((re) => re.test(a.name));
      const rb = preferred.findIndex((re) => re.test(b.name));
      return (ra === -1 ? 9 : ra) - (rb === -1 ? 9 : rb);
    });
  }, [voices]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07090e] text-white">
      <div className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full ambient-cyan blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-10 h-96 w-96 rounded-full ambient-violet blur-3xl" />
      <header className="relative mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <Mark size={34} />
          <div>
            <p className="font-display text-[15px] font-semibold tracking-tight">NEXORA Control Console</p>
            <p className="text-[11px] text-white/40">Crafted by Swiftsite Studio · {engineLabel(currentEngine())}</p>
          </div>
        </div>
        <Link to="/chat" className="rounded-full border border-white/15 px-4 py-2 text-sm text-white/80 hover:bg-white/[0.05]">Open Chat</Link>
      </header>

      <main className="relative mx-auto w-full max-w-3xl space-y-5 px-5 pb-16">
        {/* Card 1 — API Management */}
        <Card title="API Management" subtitle="Paste your Google Gemini API key. It is stored only in this browser (localStorage) and used directly by chat — never sent to any server." icon={KeyRound}>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Paste Google Gemini API Key (AIzaSy...)"
                className="h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 pr-10 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#00f2fe]/40"
                autoComplete="off"
              />
              <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-white/40 hover:text-white" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? 'Hide key' : 'Show key'}>
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <button onClick={() => void saveKey()} disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-4 text-sm font-medium text-[#07090e] disabled:opacity-50">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              Save API Key
            </button>
          </div>
          <p className={`mt-3 flex items-center gap-2 text-[13px] ${keyStatus.ok ? 'text-emerald-300' : 'text-white/50'}`}>
            <span className={`h-2 w-2 rounded-full ${keyStatus.ok ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]' : 'bg-white/25'}`} />
            {keyStatus.ok ? 'Connected · ' : 'Not connected · '}
            <span className="text-white/60">{keyStatus.message}</span>
          </p>
        </Card>

        {/* Card 2 — System Instructions Editor */}
        <Card title="System Instructions Editor" subtitle="The persona prompt for chat — Roman Urdu / English behaviour lives here. Saving updates the live chat instantly, no reload needed." icon={Mic}>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={9}
            className="w-full resize-y rounded-xl border border-white/10 bg-black/30 p-3 text-[13.5px] leading-6 text-white outline-none focus:border-[#9d4edd]/50"
          />
          <div className="mt-3 flex items-center gap-2">
            <button onClick={saveInstructions} className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-4 text-sm font-medium text-[#07090e]">
              <Save size={15} />
              {instructionsSaved ? 'Saved ✓' : 'Save Instructions'}
            </button>
            <button onClick={() => { setInstructions(DEFAULT_SYSTEM_INSTRUCTIONS); saveSystemInstructions(DEFAULT_SYSTEM_INSTRUCTIONS); push('Persona reset to the NEXORA default'); }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-white/70 hover:bg-white/[0.05]">
              <RotateCcw size={14} />
              Reset to default
            </button>
            <span className="ml-auto text-[11px] text-white/35">Live · applies to every new message</span>
          </div>
        </Card>

        {/* Card 3 — Voice Settings */}
        <Card title="Voice Settings" subtitle="Natural female neural voices for read-aloud, with pitch and rate controls. Saved instantly and used by the chat's speaker button." icon={Volume2}>
          <label className="block text-xs text-white/45">Voice</label>
          <select
            value={voiceURI}
            onChange={(e) => setVoiceURI(e.target.value)}
            className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm text-white outline-none focus:border-[#00f2fe]/40"
          >
            <option value="">Auto — best female voice (Aria / Jenny / Google Female)</option>
            {femaleFirst.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
            ))}
          </select>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center justify-between text-xs text-white/45">Pitch <span className="text-white/70">{pitch.toFixed(2)}</span></label>
              <input type="range" min={0} max={2} step={0.05} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="mt-2 w-full accent-cyan-300" />
            </div>
            <div>
              <label className="flex items-center justify-between text-xs text-white/45">Rate <span className="text-white/70">{rate.toFixed(2)}</span></label>
              <input type="range" min={0.5} max={2} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="mt-2 w-full accent-violet-400" />
            </div>
          </div>

          <button onClick={() => { if (!speak('Salam! Main NEXORA hoon, aap ki kya madad kar sakti hoon?')) push('Voice output is not supported in this browser.', 'err'); }} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-white/80 hover:bg-white/[0.05]">
            <Volume2 size={15} />
            Preview voice
          </button>
        </Card>

        <p className="pt-1 text-center text-[11px] text-white/30">
          <CheckCircle2 size={12} className="mr-1 inline text-emerald-300" />
          Every change saved here updates the live chat immediately.
        </p>
      </main>
    </div>
  );
}

export default function AdminPage() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#07090e] text-white">
        <div className="flex flex-col items-center gap-3">
          <Mark size={56} glow />
          <p className="text-sm text-white/45">Checking the owner session…</p>
        </div>
      </div>
    );
  }
  const email = (user?.email || '').toLowerCase();
  if (!user || email !== OWNER_EMAIL) return <Forbidden signedIn={Boolean(user)} />;
  return <OwnerConsole />;
}

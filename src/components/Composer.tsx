import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronDown, FileText, Loader2, Mic, Paperclip, SlidersHorizontal, Sparkles, Square, X } from 'lucide-react';
import { api, authHeaders, cn } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import { useSite } from '../contexts/SiteContext';
import type { Attachment } from '../types';

const MODELS = [
  { id: 'pro', label: 'Pro', hint: 'Gemini 1.5 Flash when a key is set, else free Mistral' },
  { id: 'fast', label: 'Fast', hint: 'Quick, short replies' },
  { id: 'core', label: 'Core', hint: 'Thorough, step-by-step answers' },
];

const TOOLS = [
  { id: 'auto', label: 'Auto', hint: 'Choose from the message' },
  { id: 'draft', label: 'Draft', hint: 'Email and writing' },
  { id: 'code', label: 'Code', hint: 'Snippets and reviews' },
  { id: 'explain', label: 'Explain', hint: 'Teach the topic' },
  { id: 'focus', label: 'Deep focus', hint: 'Longer structured answer' },
];

type Rec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

export default function Composer({
  value, onChange, onSend, streaming, onStop, model, onModel, speed, onSpeed, tool, onTool, enterToSend, canUpload = true,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string, files: Attachment[]) => void;
  streaming: boolean;
  onStop: () => void;
  model: string;
  onModel: (m: string) => void;
  speed: boolean;
  onSpeed: (v: boolean) => void;
  tool: string;
  onTool: (t: string) => void;
  enterToSend: boolean;
  canUpload?: boolean;
}) {
  const { push } = useToast();
  const { site } = useSite();
  const box = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [menu, setMenu] = useState<null | 'tools' | 'model'>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<Rec | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(200, Math.max(48, el.scrollHeight))}px`;
  }, [value]);

  useEffect(() => {
    const focus = () => box.current?.focus();
    window.addEventListener('nexora:focus', focus);
    return () => window.removeEventListener('nexora:focus', focus);
  }, []);

  async function uploadList(list: File[]) {
    if (!list.length) return;
    setUploading(true);
    try {
      const headers = await authHeaders();
      const uploaded: Attachment[] = [];
      for (const file of list.slice(0, 4)) {
        if (file.size > 3.5 * 1024 * 1024) {
          push(`${file.name} is over 3.5 MB`, 'err');
          continue;
        }
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(new Error('Could not read the file'));
          reader.readAsDataURL(file);
        });
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ fileName: file.name, fileBase64: base64, contentType: file.type || 'application/octet-stream' }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        uploaded.push(data);
      }
      setFiles((prev) => [...prev, ...uploaded].slice(0, 4));
      if (uploaded.length) push(uploaded.length === 1 ? 'File attached' : `${uploaded.length} files attached`);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Upload failed', 'err');
    } finally {
      setUploading(false);
    }
  }

  function submit() {
    if (streaming) return;
    if (!value.trim() && !files.length) return;
    onSend(value, files);
    setFiles([]);
    setMenu(null);
  }

  function toggleMic() {
    const Ctor = (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;
    if (!Ctor) {
      push('Voice input is not supported in this browser.', 'err');
      return;
    }
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (ev) => {
      const said = Array.from(ev.results).map((r) => r[0]?.transcript || '').join(' ');
      onChange(said);
    };
    rec.onerror = () => {
      setListening(false);
      push('Microphone could not start. Check permission.', 'err');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  const modelLabel = MODELS.find((m) => m.id === model)?.label || 'Pro';
  const canSend = Boolean(value.trim() || files.length);

  return (
    <div className="relative px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 sm:px-6">
      <div className="pointer-events-none absolute -top-8 left-0 right-0 h-8 bg-gradient-to-t from-[#07090e] to-transparent" />
      <div
        className="glass mx-auto w-full max-w-[920px] rounded-[28px] px-4 pb-3 pt-3 shadow-[0_0_0_1px_rgba(0,242,254,0.07),0_0_36px_rgba(157,78,221,0.14),0_24px_80px_rgba(0,0,0,0.55)]"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (canUpload) void uploadList(Array.from(e.dataTransfer.files || []));
        }}
      >
        {files.length > 0 && (
          <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {files.map((f) => (
              <span key={f.url} className="inline-flex max-w-full shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] py-1 pl-1.5 pr-2 text-xs text-white/75">
                {f.kind === 'image' ? <img src={f.url} alt="" className="h-8 w-8 rounded-lg object-cover" /> : <FileText size={14} className="ml-1 text-cyan-200/80" />}
                <span className="truncate">{f.name}</span>
                <button onClick={() => setFiles((prev) => prev.filter((x) => x.url !== f.url))} aria-label="Remove file"><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-start gap-2">
          {!value && <Sparkles size={16} className="mt-3 shrink-0 text-[#00f2fe]/80" />}
        <textarea
          ref={box}
          value={value}
          rows={1}
          placeholder="Ask me anything — English ya Roman Urdu..."
          className="max-h-[200px] min-h-[48px] w-full resize-none bg-transparent px-1.5 text-[15px] leading-6 text-white outline-none placeholder:text-white/32"
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => {
            if (!canUpload) return;
            const imgs = Array.from(e.clipboardData.files || []).filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf');
            if (imgs.length) void uploadList(imgs);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && enterToSend) {
              e.preventDefault();
              submit();
            }
          }}
        />
        </div>
        <div className="mt-1 flex items-center gap-0.5">
          <input ref={fileRef} type="file" className="hidden" multiple accept="image/*,.pdf,.txt,.md,.csv,.json,.ts,.tsx,.js,.py" onChange={(e) => { void uploadList(Array.from(e.target.files || [])); e.target.value = ''; }} />
          {canUpload && site.uploads_enabled && <button className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-3 text-[13px] text-white/70 hover:bg-white/[0.05] hover:text-white" onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}
            <span className="hidden sm:inline">Attach</span>
          </button>}
          <div className="relative">
            <button className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-3 text-[13px] hover:bg-white/[0.05]', tool !== 'auto' ? 'text-[#00f2fe]' : 'text-white/70 hover:text-white')} onClick={() => setMenu(menu === 'tools' ? null : 'tools')}>
              <SlidersHorizontal size={15} />
              <span className="hidden sm:inline">Tools</span>
            </button>
            {menu === 'tools' && (
              <div className="absolute bottom-11 left-0 z-30 w-56 rounded-2xl border border-white/10 bg-[#11161f] p-1.5 shadow-2xl">
                {TOOLS.map((t) => (
                  <button key={t.id} className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-white/[0.05]" onClick={() => { onTool(t.id); setMenu(null); }}>
                    <span className="mt-0.5 w-4">{tool === t.id ? <Check size={14} className="text-[#00f2fe]" /> : null}</span>
                    <span>
                      <span className="block text-sm text-white">{t.label}</span>
                      <span className="block text-xs text-white/40">{t.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
          <button className="inline-flex h-9 items-center gap-2 rounded-full border border-white/10 px-2.5 text-[13px] text-white/70 hover:bg-white/[0.05]" onClick={() => onSpeed(!speed)} role="switch" aria-checked={speed}>
            <span>Speed</span>
            <span className={cn('relative h-[18px] w-8 rounded-full transition', speed ? 'bg-gradient-to-r from-[#00f2fe] to-[#9d4edd]' : 'bg-white/15')}>
              <span className={cn('absolute top-[2px] h-[14px] w-[14px] rounded-full transition', speed ? 'left-[16px] bg-[#07090e]' : 'left-[2px] bg-white/70')} />
            </span>
          </button>
            <div className="relative">
              <button className="inline-flex h-9 items-center gap-1 rounded-full px-2 text-[13px] text-white/80 hover:bg-white/[0.05]" onClick={() => setMenu(menu === 'model' ? null : 'model')}>
                {modelLabel}
                <ChevronDown size={14} className="text-white/45" />
              </button>
              {menu === 'model' && (
                <div className="absolute bottom-11 right-0 z-30 w-64 rounded-2xl border border-white/10 bg-[#11161f] p-1.5 shadow-2xl">
                  {MODELS.map((m) => (
                    <button key={m.id} className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-white/[0.05]" onClick={() => { onModel(m.id); setMenu(null); }}>
                      <span className="mt-0.5 w-4">{model === m.id ? <Check size={14} className="text-[#00f2fe]" /> : null}</span>
                      <span>
                        <span className="block text-sm text-white">{m.label}</span>
                        <span className="block text-xs text-white/40">{m.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {streaming ? (
              <button onClick={onStop} className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/10 text-white" aria-label="Stop generating">
                <Square size={12} fill="currentColor" />
              </button>
            ) : (
              <button onClick={submit} disabled={!canSend} className={cn('grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] text-[#07090e] shadow-[0_0_26px_rgba(0,242,254,0.35),0_0_26px_rgba(157,78,221,0.35)] transition hover:brightness-110', !canSend && 'opacity-40')} aria-label="Send">
                <ArrowUp size={18} strokeWidth={2.5} />
              </button>
            )}
            {site.voice_enabled && <button className={cn('grid h-9 w-9 place-items-center rounded-full', listening ? 'bg-rose-500/20 text-rose-200' : 'text-white/55 hover:bg-white/[0.05] hover:text-white')} onClick={toggleMic} aria-label="Voice input">
              <Mic size={16} />
            </button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export async function saveLibrary(title: string, content: string) {
  return api('/api/library', { method: 'POST', body: JSON.stringify({ title, content, kind: 'note' }) });
}

import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Copy, Check, ChevronRight, GraduationCap, Lightbulb, List, Mail, RefreshCw, Rocket, Volume2, BookmarkPlus, Wrench } from 'lucide-react';
import Logo, { Mark } from '../components/Logo';
import Composer from '../components/Composer';
import Markdown from '../components/Markdown';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { useSite } from '../contexts/SiteContext';
import { useToast } from '../contexts/ToastContext';
import { api, authHeaders, cn, titleFrom } from '../lib/api';

import type { Attachment, Message } from '../types';

const CARDS = [
  { title: 'Personal Project', icon: Rocket, color: 'text-violet-300', prompt: 'Help me plan a personal project from idea to a shippable first version. Ask what it is if I have not said, then give a realistic roadmap with non-goals and this week\'s work.' },
  { title: 'Generate an Email', icon: Mail, color: 'text-emerald-300', prompt: 'Draft a clear professional email. If I have not given the recipient and purpose, ask for them and show the shape of the email you will write.' },
  { title: 'Summarize', icon: List, color: 'text-sky-300', prompt: 'Summarize the text I provide. If I have not pasted it yet, tell me exactly what to send and the format you will return: a short read, the load-bearing lines, and any actions.' },
  { title: 'Creative Brainstorm', icon: Lightbulb, color: 'text-amber-200', prompt: 'Let\'s brainstorm. If I have not named a topic, ask for one constraint. If I have, give distinct directions I can choose between, not synonyms.' },
  { title: 'Learn Something New', icon: GraduationCap, color: 'text-pink-300', prompt: 'Teach me something new. If I have not named the topic, ask what it is and my level. Then explain it in layers: intuition, what matters, an example, and one thing to try.' },
  { title: 'Solve a Problem', icon: Wrench, color: 'text-cyan-300', prompt: 'Help me solve a problem. If I have not described it, ask what I expected, what happened, and what I already tried. Then restate it and recommend the smallest next experiment.' },
];

function femaleVoice() {
  const voices = window.speechSynthesis.getVoices();
  const saved = localStorage.getItem('nexora-voice');
  if (saved === 'aria' || saved === 'jenny' || saved === 'google-female') {
    const hint = saved === 'google-female' ? /google .*female/i : new RegExp(saved, 'i');
    const named = voices.find((voice) => hint.test(voice.name) && /^en/i.test(voice.lang));
    if (named) return named;
  }
  if (saved) {
    const picked = voices.find((voice) => voice.voiceURI === saved);
    if (picked) return picked;
  }
  const ranked = [/google uk english female/i, /google us english female/i, /microsoft .*natural.*female/i, /microsoft aria/i, /microsoft zira/i, /samantha/i, /female/i];
  for (const pattern of ranked) {
    const hit = voices.find((voice) => pattern.test(`${voice.name} ${voice.voiceURI}`) && /^en/i.test(voice.lang));
    if (hit) return hit;
  }
  return voices.find((voice) => /^en/i.test(voice.lang) && /female|zira|samantha|victoria|karen|moira|aria/i.test(voice.name));
}

function speak(text: string) {
  if (!window.speechSynthesis) return false;
  const start = () => {
    window.speechSynthesis.cancel();
    const plain = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[#>*_`~|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const utter = new SpeechSynthesisUtterance(plain.slice(0, 1800));
    const voice = femaleVoice();
    if (voice) utter.voice = voice;
    utter.pitch = 1.05;
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  };
  if (window.speechSynthesis.getVoices().length) start();
  else window.speechSynthesis.addEventListener('voiceschanged', start, { once: true });
  return true;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Late night session? NEXORA is here to help.';
  if (hour < 12) return 'Good morning. What are we building today?';
  if (hour < 17) return 'Good afternoon. What should we make of this?';
  if (hour < 21) return 'Good evening. What are we building today?';
  return 'Late night session? NEXORA is here to help.';
}

function StatusLine() {
  const lines = ['Synthesizing thoughts...', 'Reading the thread...', 'Polishing your answer...'];
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((n) => (n + 1) % lines.length), 1600);
    return () => window.clearInterval(timer);
  }, []);
  return <p className="px-1 text-sm text-white/45 transition-opacity duration-300">{lines[index]}</p>;
}

function visitorError(message: string) {
  if (/missing key|gemini_api_key|offline|api key/i.test(message)) return 'Could not finish that reply. Please try again.';
  return message;
}

export default function ChatPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, conversations, refresh } = useWorkspace();
  const { site } = useSite();
  const { push } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [model, setModel] = useState('pro');
  const [speed, setSpeed] = useState(true);
  const [tool, setTool] = useState('auto');
  const [copied, setCopied] = useState<number | null>(null);
  const [engineProgress, setEngineProgress] = useState<{ progress: number; text: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamingRef = useRef(false);
  const sendRef = useRef<(text: string, files: Attachment[]) => Promise<void>>(async () => {});
  const booted = useRef(false);
  const autoHandled = useRef(false);

  const convo = conversations.find((c) => String(c.id) === id);

  useEffect(() => {
    if (booted.current || !settings) return;
    booted.current = true;
    setModel(settings.default_model || 'pro');
    setSpeed(settings.speed_mode !== false);
  }, [settings]);

  useEffect(() => {
    if (!id) {
      setMessages([]);
      setLoading(false);
      setError('');
      return;
    }
    let cancel = false;
    setLoading(true);
    setError('');
    api<Message[]>(`/api/messages?conversationId=${id}`)
      .then((rows) => {
        if (cancel || streamingRef.current) return;
        setMessages(Array.isArray(rows) ? rows : []);
      })
      .catch((err: Error) => { if (!cancel) setError(err.message); })
      .finally(() => { if (!cancel) setLoading(false); });
    return () => { cancel = true; };
  }, [id]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages, streaming]);

  async function ensureConversation(text: string) {
    if (id) return Number(id);
    const created = await api<{ id: number }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: titleFrom(text), model, speed }),
    });
    await refresh();
    return created.id;
  }

  async function send(text: string, files: Attachment[] = []) {
    const clean = text.trim();
    if (!clean && !files.length) return;
    if (streamingRef.current) return;
    if (!id) {
      try {
        const nextId = await ensureConversation(clean || files[0]?.name || 'New chat');
        navigate(`/c/${nextId}`, { state: { autoSend: clean || `Attached ${files.length} file(s).`, attachments: files } });
      } catch (err) {
        push(err instanceof Error ? err.message : 'Could not start chat', 'err');
      }
      return;
    }
    setError('');
    setDraft('');
    const userMsg: Message = {
      role: 'user',
      content: clean || `Attached ${files.length} file${files.length > 1 ? 's' : ''}.`,
      attachments: files,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg, { role: 'assistant', content: '', pending: true }]);
    streamingRef.current = true;
    setStreaming(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    abortRef.current = controller;
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ conversationId: Number(id), content: clean, attachments: files, model, speed, tool }),
        signal: controller.signal,
      });
      const type = res.headers.get('content-type') || '';
      if (!res.ok || !type.includes('text/event-stream')) {
        const data = await res.json().catch(() => ({ error: 'The AI request failed.' }));
        throw new Error(data.error || 'The AI request failed.');
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error('This browser cannot read a streamed reply.');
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
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = JSON.parse(trimmed.slice(5).trim()) as { token?: string; error?: string; done?: boolean; provider?: string; messageId?: number };
          if (payload.error) throw new Error(payload.error);
          if (payload.token) {
            acc += payload.token;
            const snapshot = acc;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: snapshot, pending: false, provider: payload.provider || 'gemini' };
              return next;
            });
          }
          if (payload.done && settings?.voice_out) speak(acc);
        }
      }
      if (!acc.trim()) throw new Error('The AI provider returned no text. No reply was invented.');
      refresh().catch(() => {});
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        const message = visitorError('The request timed out after 30 seconds. No reply was saved.');
        setError(message);
        push(message, 'err');
        setMessages((prev) => prev.filter((m) => !(m.role === 'assistant' && !m.content)));
        refresh().catch(() => {});
      } else {
        const message = visitorError(err instanceof Error ? err.message : 'Chat failed');
        setError(message);
        push(message, 'err');
        api('/api/local-ai', { method: 'POST', body: JSON.stringify({ action: 'error' }) }).catch(() => {});
        setMessages((prev) => prev.filter((m) => !(m.role === 'assistant' && !m.content)));
      }
    } finally {
      window.clearTimeout(timer);
      setEngineProgress(null);
      streamingRef.current = false;
      setStreaming(false);
      abortRef.current = null;
    }
  }
  sendRef.current = send;

  useEffect(() => {
    const state = location.state as { autoSend?: string; attachments?: Attachment[]; prefill?: string } | null;
    if (!state || autoHandled.current) return;
    if (state.prefill) {
      autoHandled.current = true;
      setDraft(state.prefill);
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    if (state.autoSend && id) {
      autoHandled.current = true;
      const prompt = state.autoSend;
      const files = state.attachments || [];
      navigate(location.pathname, { replace: true, state: null });
      void sendRef.current(prompt, files);
    }
  }, [id, location.pathname, location.state, navigate]);

  async function regenerate() {
    if (!id || streaming) return;
    setMessages((prev) => {
      const next = [...prev];
      if (next[next.length - 1]?.role === 'assistant') next.pop();
      next.push({ role: 'assistant', content: '', pending: true });
      return next;
    });
    streamingRef.current = true;
    setStreaming(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    abortRef.current = controller;
    try {
      const headers = await authHeaders();
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ conversationId: Number(id), regenerate: true, model, speed, tool }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: 'Could not regenerate' }));
        throw new Error(data.error || 'Could not regenerate');
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error('This browser cannot read a streamed reply.');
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
          const payload = JSON.parse(line.trim().slice(5).trim()) as { token?: string; error?: string };
          if (payload.error) throw new Error(payload.error);
          if (payload.token) {
            acc += payload.token;
            const snapshot = acc;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: snapshot, pending: false, provider: 'gemini' };
              return next;
            });
          }
        }
      }
      if (!acc.trim()) throw new Error('The AI provider returned no text. No reply was invented.');
      refresh().catch(() => {});
    } catch (err) {
      const message = visitorError((err as Error).name === 'AbortError'
        ? 'Regenerate timed out. Please try again.'
        : (err instanceof Error ? err.message : 'Regenerate failed'));
      push(message, 'err');
      setMessages((prev) => prev.filter((m) => !(m.role === 'assistant' && !m.content)));
    } finally {
      window.clearTimeout(timer);
      setEngineProgress(null);
      streamingRef.current = false;
      setStreaming(false);
    }
  }

  async function rename(title: string) {
    if (!id) return;
    await api('/api/conversations', { method: 'PUT', body: JSON.stringify({ id: Number(id), title }) });
    refresh().catch(() => {});
  }

  const showWelcome = !id && messages.length === 0 && !streaming;

  return (
    <div className="flex h-full flex-col">
      <div ref={scroller} className="soft-scroll min-h-0 flex-1 overflow-y-auto">
        {showWelcome ? (
          <div className="flex min-h-full flex-col justify-center px-4 py-8">
            <div className="mx-auto w-full max-w-[760px]">
              <div className="flex justify-center">
                <span className="grid h-[132px] w-[132px] place-items-center rounded-full shadow-[0_0_48px_rgba(80,190,255,0.45),0_0_90px_rgba(168,85,247,0.35)]">
                  <Mark size={128} />
                </span>
              </div>
              <h1 className="mx-auto mt-6 max-w-[680px] text-center font-display text-[28px] font-medium leading-[1.18] tracking-[-0.03em] text-white sm:text-[34px] md:text-[40px]">
                Got something on <span className="grad-text">your mind?</span> Let&apos;s chat.
              </h1>
              <p className="mx-auto mt-3 max-w-[520px] text-center text-[14.5px] leading-relaxed text-[#8d8d9a]">
                Ask anything — from simple ideas to complex tasks. NEXORA AI is here to think with you.
              </p>
              {site.cards_enabled && <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(site.suggestions.length ? site.suggestions : CARDS).map((card, i) => {
                  const Icon = CARDS.find((item) => item.title === card.title)?.icon || CARDS[i]?.icon || Rocket;
                  return (
                  <motion.button
                    key={card.title}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i }}
                    whileHover={{ y: -2 }}
                    onClick={() => { setDraft(''); void send(card.prompt); }}
                    className="group rounded-full p-px text-left shadow-[0_0_0_1px_rgba(255,255,255,0.06)] transition duration-200 hover:bg-gradient-to-r hover:from-cyan-300/70 hover:to-violet-400/70"
                  >
                    <span className="flex h-full items-center gap-3 rounded-full border border-white/10 bg-[#10141c]/80 px-4 py-3 backdrop-blur-md transition duration-300 group-hover:border-transparent">
                      <Icon size={16} className={CARDS[i]?.color || 'text-cyan-200'} />
                      <span className="flex-1 text-[14px] text-white/90">{card.title}</span>
                      <ChevronRight size={14} className="text-white/35" />
                    </span>
                  </motion.button>
                  );
                })}
              </div>}
              <p className="mt-8 text-center text-[11px] text-white/30">© 2026 NEXORA AI. Crafted by Swiftsite Studio.</p>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[820px] px-4 py-4 sm:px-6">
            {id && (
              <div className="mb-4 flex items-center justify-center">
                <input
                  key={convo?.title || id}
                  defaultValue={convo?.title || 'New chat'}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next && next !== convo?.title) rename(next).catch(() => push('Could not rename', 'err'));
                  }}
                  className="w-full max-w-sm bg-transparent text-center text-sm text-white/55 outline-none focus:text-white"
                  aria-label="Conversation title"
                />
              </div>
            )}
            {loading && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-white/[0.04]" />)}</div>}
            {error && <div className="mb-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">{error}</div>}
            <div className="space-y-6">
              {messages.map((m, i) => {
                const last = i === messages.length - 1;
                if (m.role === 'user') {
                  return (
                    <div key={m.id || `u-${i}`} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl border border-white/8 bg-white/[0.05] px-4 py-3 text-[15px] leading-6 text-white">
                        {m.attachments?.length ? (
                          <div className="mb-2 flex flex-wrap gap-2">
                            {m.attachments.map((a) => a.kind === 'image'
                              ? <img key={a.url} src={a.url} alt={a.name} className="h-24 w-24 rounded-xl object-cover" />
                              : <span key={a.url} className="rounded-lg bg-black/30 px-2 py-1 text-xs text-white/70">{a.name}</span>)}
                          </div>
                        ) : null}
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={m.id || `a-${i}`} className="flex gap-3">
                    <Logo size={28} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      {m.pending && !m.content ? <StatusLine /> : (
                        <Markdown text={m.content} />
                      )}
                      {streaming && last && m.content && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-cyan-200/80" />}
                      {!m.pending && m.content && !streaming && (
                        <div className="mt-2 flex items-center gap-1 text-white/40">
                          <button className="rounded-lg p-1.5 hover:bg-white/[0.05] hover:text-white" aria-label="Copy" onClick={() => {
                            navigator.clipboard.writeText(m.content).then(() => {
                              setCopied(i);
                              push('Copied');
                              window.setTimeout(() => setCopied(null), 1200);
                            }).catch(() => push('Could not copy', 'err'));
                          }}>{copied === i ? <Check size={14} /> : <Copy size={14} />}</button>
                          {last && (
                            <button className="rounded-lg p-1.5 hover:bg-white/[0.05] hover:text-white" aria-label="Regenerate" onClick={() => void regenerate()}>
                              <RefreshCw size={14} />
                            </button>
                          )}
                          <button className="rounded-lg p-1.5 hover:bg-white/[0.05] hover:text-white" aria-label="Read aloud" onClick={() => {
                            if (!speak(m.content)) push('Voice output is not supported in this browser.', 'err');
                          }}><Volume2 size={14} /></button>
                          <button className="rounded-lg p-1.5 hover:bg-white/[0.05] hover:text-white" aria-label="Save to library" onClick={() => {
                            api('/api/library', { method: 'POST', body: JSON.stringify({ title: titleFrom(m.content), content: m.content, kind: 'note' }) })
                              .then(() => push('Saved to Library'))
                              .catch((err: Error) => push(err.message, 'err'));
                          }}><BookmarkPlus size={14} /></button>
                          {m.provider && <span className="ml-1 text-[11px] text-white/28">{m.provider === 'webllm' ? 'Local model' : m.provider === 'gemini' ? 'Gemini' : 'Saved'}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {engineProgress && (
        <div className="mx-auto w-full max-w-[920px] px-4 pb-1 text-xs text-white/50">
          <p>{engineProgress.text || 'Loading local model'} · {Math.round((engineProgress.progress || 0) * 100)}%</p>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-1 bg-cyan-300" style={{ width: `${Math.round((engineProgress.progress || 0) * 100)}%` }} /></div>
        </div>
      )}
      <Composer
        value={draft}
        onChange={setDraft}
        onSend={(text, files) => { void send(text, files); }}
        streaming={streaming}
        onStop={() => abortRef.current?.abort()}
        model={model}
        onModel={(m) => {
          setModel(m);
          api('/api/settings', { method: 'PUT', body: JSON.stringify({ default_model: m }) }).catch(() => {});
        }}
        speed={speed}
        onSpeed={(v) => {
          setSpeed(v);
          api('/api/settings', { method: 'PUT', body: JSON.stringify({ speed_mode: v }) }).catch(() => {});
        }}
        tool={tool}
        onTool={setTool}
        enterToSend={settings?.enter_to_send !== false}
      />
    </div>
  );
}

export { cn };

import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookmarkPlus, Check, ChevronRight, Copy, GraduationCap, Lightbulb, List, Mail, RefreshCw, Rocket, Volume2, Wrench } from 'lucide-react';
import Logo, { Mark } from '../components/Logo';
import Composer from '../components/Composer';
import Markdown from '../components/Markdown';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { useSite } from '../contexts/SiteContext';
import { useToast } from '../contexts/ToastContext';
import { api, cn, titleFrom } from '../lib/api';
import * as dataStore from '../lib/dataStore';
import { currentEngine, engineLabel, generateReply } from '../lib/aiClient';
import { speak } from '../lib/voice';

import type { Attachment, Message } from '../types';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const CARDS = [
  { title: 'Personal Project', icon: Rocket, color: 'text-purple-300', glow: 'group-hover:shadow-[0_0_22px_rgba(192,132,252,0.35)]', prompt: 'Help me plan a personal project from idea to a shippable first version. Ask what it is if I have not said, then give a realistic roadmap with non-goals and this week\'s work.' },
  { title: 'Generate an Email', icon: Mail, color: 'text-emerald-300', glow: 'group-hover:shadow-[0_0_22px_rgba(110,231,183,0.35)]', prompt: 'Draft a clear professional email. If I have not given the recipient and purpose, ask for them and show the shape of the email you will write.' },
  { title: 'Summarize', icon: List, color: 'text-blue-300', glow: 'group-hover:shadow-[0_0_22px_rgba(147,197,253,0.35)]', prompt: 'Summarize the text I provide. If I have not pasted it yet, tell me exactly what to send and the format you will return: a short read, the load-bearing lines, and any actions.' },
  { title: 'Creative Brainstorm', icon: Lightbulb, color: 'text-yellow-200', glow: 'group-hover:shadow-[0_0_22px_rgba(253,224,71,0.35)]', prompt: 'Let\'s brainstorm. If I have not named a topic, ask for one constraint. If I have, give distinct directions I can choose between, not synonyms.' },
  { title: 'Learn Something New', icon: GraduationCap, color: 'text-pink-300', glow: 'group-hover:shadow-[0_0_22px_rgba(249,168,212,0.35)]', prompt: 'Teach me something new. If I have not named the topic, ask what it is and my level. Then explain it in layers: intuition, what matters, an example, and one thing to try.' },
  { title: 'Solve a Problem', icon: Wrench, color: 'text-cyan-300', glow: 'group-hover:shadow-[0_0_22px_rgba(103,232,249,0.35)]', prompt: 'Help me solve a problem. If I have not described it, ask what I expected, what happened, and what I already tried. Then restate it and recommend the smallest next experiment.' },
];

function StatusLine() {
  const lines = ['Thinking...', 'Reading the thread...', 'Polishing your answer...'];
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((n) => (n + 1) % lines.length), 1600);
    return () => window.clearInterval(timer);
  }, [lines.length]);
  return <p className="px-1 text-sm text-white/45 transition-opacity duration-300">{lines[index]}</p>;
}

function providerLabel(provider?: string | null) {
  if (provider === 'gemini-pro' || provider === 'gemini') return 'Gemini 1.5 Flash';
  if (provider === 'free-mistral') return 'Free · Mistral';
  return 'Saved';
}

export default function ChatPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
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
  const scroller = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamingRef = useRef(false);
  const messagesRef = useRef<Message[]>([]);
  const skipFetchId = useRef<string | null>(null);
  const providerRef = useRef<string>('free-mistral');
  const booted = useRef(false);

  const convo = conversations.find((c) => String(c.id) === id);
  const engine = currentEngine();

  useEffect(() => {
    if (booted.current || !settings) return;
    booted.current = true;
    setModel(settings.default_model || 'pro');
    setSpeed(settings.speed_mode !== false);
  }, [settings]);

  useEffect(() => {
    if (skipFetchId.current === id) {
      skipFetchId.current = null;
      return;
    }
    if (!id) {
      messagesRef.current = [];
      setMessages([]);
      setLoading(false);
      setError('');
      return;
    }
    let cancel = false;
    setLoading(true);
    setError('');
    dataStore.listMessages(id)
      .then((rows) => {
        if (cancel) return;
        const arr = Array.isArray(rows) ? rows : [];
        messagesRef.current = arr;
        setMessages(arr);
      })
      .catch((err: Error) => { if (!cancel) setError(err.message); })
      .finally(() => { if (!cancel) setLoading(false); });
    return () => { cancel = true; };
  }, [id]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages, streaming]);

  useEffect(() => {
    const state = location.state as { prefill?: string } | null;
    if (!state?.prefill) return;
    setDraft(state.prefill);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  /** Cosmetic typewriter: the full real reply is already generated + persisted. */
  async function reveal(full: string, signal?: AbortSignal) {
    const parts = full.split(/(\s+)/);
    const step = Math.max(2, Math.ceil(parts.length / 90));
    for (let i = 0; i < parts.length; i += step) {
      if (signal?.aborted) break;
      const snapshot = parts.slice(0, i + step).join('');
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: snapshot, pending: false, provider: providerRef.current };
        return next;
      });
      await sleep(18);
    }
    setMessages((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: full, pending: false, provider: providerRef.current };
      return next;
    });
  }

  function dropPendingPlaceholder() {
    setMessages((prev) => {
      const next = prev.filter((m) => !(m.role === 'assistant' && m.pending && !m.content));
      messagesRef.current = next;
      return next;
    });
  }

  async function finishReply(reply: string, provider: string, convId: number, signal: AbortSignal) {
    providerRef.current = provider;
    await dataStore.addMessage(convId, { role: 'assistant', content: reply, model, provider }).catch(() => {});
    await reveal(reply, signal);
    refresh().catch(() => {});
    if (settings?.voice_out) speak(reply);
  }

  async function send(text: string, files: Attachment[] = []) {
    const clean = text.trim();
    if (!clean && !files.length) return;
    if (streamingRef.current) return;
    setError('');
    setDraft('');
    const userMsg: Message = {
      role: 'user',
      content: clean || `Attached ${files.length} file${files.length > 1 ? 's' : ''}.`,
      attachments: files,
      created_at: new Date().toISOString(),
    };
    const pending: Message = { role: 'assistant', content: '', pending: true };
    const withPending = [...messagesRef.current, userMsg, pending];
    messagesRef.current = withPending;
    setMessages(withPending);
    streamingRef.current = true;
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let convId = id ? Number(id) : null;
    try {
      if (!convId) {
        const created = await dataStore.createConversation({ title: titleFrom(clean || files[0]?.name || 'New chat'), model, speed });
        convId = created.id;
        skipFetchId.current = String(created.id);
        navigate(`/c/${created.id}`, { replace: true });
      }
      void dataStore.addMessage(convId, { role: 'user', content: userMsg.content, attachments: files, model, provider: 'user' }).catch(() => {});
      const thread = messagesRef.current.filter((m) => !m.pending);
      const { text: reply, provider } = await generateReply({ messages: thread, model, speed, tool, signal: controller.signal });
      await finishReply(reply, provider, convId, controller.signal);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Chat failed';
      setError(message);
      push(message, 'err');
      dropPendingPlaceholder();
    } finally {
      streamingRef.current = false;
      setStreaming(false);
      abortRef.current = null;
    }
  }

  async function regenerate() {
    if (!id || streaming) return;
    setError('');
    streamingRef.current = true;
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await dataStore.deleteLastAssistant(id).catch(() => {});
      const base = [...messagesRef.current];
      while (base.length && base[base.length - 1].role === 'assistant') base.pop();
      const pending: Message = { role: 'assistant', content: '', pending: true };
      const withPending = [...base, pending];
      messagesRef.current = withPending;
      setMessages(withPending);
      const { text: reply, provider } = await generateReply({ messages: base, model, speed, tool, signal: controller.signal });
      await finishReply(reply, provider, Number(id), controller.signal);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Regenerate failed';
      setError(message);
      push(message, 'err');
      dropPendingPlaceholder();
    } finally {
      streamingRef.current = false;
      setStreaming(false);
      abortRef.current = null;
    }
  }

  async function rename(title: string) {
    if (!id) return;
    await dataStore.updateConversation(Number(id), { title });
    refresh().catch(() => {});
  }

  const showWelcome = !id && messages.length === 0 && !loading && !streaming;

  return (
    <div className="relative flex h-full flex-col">
      {/* Ambient OLED neon lights (spec section 2). */}
      <div className="pointer-events-none absolute -left-24 top-16 h-80 w-80 rounded-full ambient-cyan blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-24 h-96 w-96 rounded-full ambient-violet blur-3xl" />
      <div ref={scroller} className="soft-scroll min-h-0 flex-1 overflow-y-auto">
        {showWelcome ? (
          <div className="relative flex min-h-full flex-col justify-center px-4 py-8">
            <div className="mx-auto w-full max-w-[760px]">
              <div className="flex justify-center">
                <span className="relative grid place-items-center">
                  <span className="neon-halo absolute h-[150px] w-[150px] rounded-full bg-[radial-gradient(closest-side,rgba(0,242,254,0.28),rgba(157,78,221,0.22),transparent)] blur-xl" />
                  <Mark size={132} glow />
                </span>
              </div>
              <h1 className="mx-auto mt-7 max-w-[680px] text-center font-display text-[28px] font-medium leading-[1.18] tracking-[-0.03em] text-white sm:text-[34px] md:text-[40px]">
                Got something on <span className="grad-text">your mind?</span> Let&apos;s chat.
              </h1>
              <p className="mx-auto mt-3 max-w-[520px] text-center text-[14.5px] leading-relaxed text-[#8d8d9a]">
                Ask anything — from simple ideas to complex tasks. English ya Roman Urdu, NEXORA replies in your language.
              </p>
              <div className="mt-4 flex justify-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11.5px] text-white/60">
                  <span className={cn('h-1.5 w-1.5 rounded-full', engine === 'gemini-pro' ? 'bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]' : 'bg-[#00f2fe] shadow-[0_0_8px_rgba(0,242,254,0.9)]')} />
                  {engineLabel(engine)}
                </span>
              </div>
              {site.cards_enabled && <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(site.suggestions.length ? site.suggestions : CARDS).map((card, i) => {
                  const preset = CARDS.find((item) => item.title === card.title) || CARDS[i] || CARDS[0];
                  const Icon = (card as typeof CARDS[number]).icon || preset.icon;
                  return (
                  <motion.button
                    key={card.title}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i }}
                    whileHover={{ y: -2 }}
                    onClick={() => { setDraft(''); void send(('prompt' in card && card.prompt) || preset.prompt); }}
                    className="group rounded-full p-px text-left shadow-[0_0_0_1px_rgba(255,255,255,0.06)] transition duration-200 hover:bg-gradient-to-r hover:from-[#00f2fe]/70 hover:to-[#9d4edd]/70"
                  >
                    <span className={cn('flex h-full items-center gap-3 rounded-full border border-white/10 bg-[#0d1119]/80 px-4 py-3 backdrop-blur-md transition duration-300 group-hover:border-transparent', preset.glow)}>
                      <Icon size={16} className={preset.color} />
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
                      {streaming && last && m.content && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-[#00f2fe]/80" />}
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
                          {user && (
                            <button className="rounded-lg p-1.5 hover:bg-white/[0.05] hover:text-white" aria-label="Save to library" onClick={() => {
                              api('/api/library', { method: 'POST', body: JSON.stringify({ title: titleFrom(m.content), content: m.content, kind: 'note' }) })
                                .then(() => push('Saved to Library'))
                                .catch((err: Error) => push(err.message, 'err'));
                            }}><BookmarkPlus size={14} /></button>
                          )}
                          {m.provider && <span className="ml-1 text-[11px] text-white/28">{providerLabel(m.provider)}</span>}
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
      <Composer
        value={draft}
        onChange={setDraft}
        onSend={(text, files) => { void send(text, files); }}
        streaming={streaming}
        onStop={() => abortRef.current?.abort()}
        model={model}
        onModel={(m) => {
          setModel(m);
          if (user) api('/api/settings', { method: 'PUT', body: JSON.stringify({ default_model: m }) }).catch(() => {});
        }}
        speed={speed}
        onSpeed={(v) => {
          setSpeed(v);
          if (user) api('/api/settings', { method: 'PUT', body: JSON.stringify({ speed_mode: v }) }).catch(() => {});
        }}
        tool={tool}
        onTool={setTool}
        enterToSend={settings?.enter_to_send !== false}
        canUpload={Boolean(user)}
      />
    </div>
  );
}

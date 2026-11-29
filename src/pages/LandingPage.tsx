import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bot, Brain, ChevronRight, Globe2, GraduationCap, Languages, Lightbulb, List, Lock, Mail, Rocket, ShieldCheck, Smartphone, Sparkles, Wrench, Zap } from 'lucide-react';
import { Mark } from '../components/Logo';

const FEATURES = [
  { icon: Rocket, color: 'text-purple-300', title: 'Personal projects', body: 'From raw idea to a shippable plan with weekly steps and non-goals.' },
  { icon: Mail, color: 'text-emerald-300', title: 'Emails drafted', body: 'Clear, professional drafts with a subject line and a shorter alternate.' },
  { icon: List, color: 'text-blue-300', title: 'Instant summaries', body: 'Long text condensed into the lines that actually carry the point.' },
  { icon: Lightbulb, color: 'text-yellow-200', title: 'Creative brainstorms', body: 'Distinct directions you can choose between — not synonyms of one idea.' },
  { icon: GraduationCap, color: 'text-pink-300', title: 'Learn anything', body: 'Layered explanations: intuition first, then detail, then one thing to try.' },
  { icon: Wrench, color: 'text-cyan-300', title: 'Problems solved', body: 'Restated clearly, with the smallest next experiment to run.' },
];

const BADGES = [
  { icon: Sparkles, label: 'Crafted by Swiftsite Studio' },
  { icon: Zap, label: 'Free mode — no API key needed' },
  { icon: Languages, label: 'English + Roman Urdu' },
  { icon: Smartphone, label: 'Installable PWA' },
  { icon: Lock, label: 'Private by design' },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const [creator, setCreator] = useState('Swiftsite Studio');
  useEffect(() => {
    fetch('/api/website').then((r) => r.json()).then((data) => {
      if (data?.creator_name) setCreator(data.creator_name);
    }).catch(() => {});
  }, []);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches;
    if (standalone) navigate('/chat', { replace: true });
  }, [navigate]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07090e] text-white">
      {/* Ambient OLED neon lights */}
      <div className="pointer-events-none absolute -left-32 top-4 h-[420px] w-[420px] rounded-full ambient-cyan blur-3xl" />
      <div className="pointer-events-none absolute -right-28 top-64 h-[460px] w-[460px] rounded-full ambient-violet blur-3xl" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <Mark size={36} glow />
          <span className="font-display text-lg tracking-tight">NEXORA <span className="text-white/55">AI</span></span>
        </div>
        <nav className="flex items-center gap-2">
          <Link to="/login" className="rounded-full px-3 py-2 text-sm text-white/70 hover:text-white">Sign in</Link>
          <Link to="/chat" className="rounded-full bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-4 py-2 text-sm font-medium text-[#07090e] shadow-[0_0_24px_rgba(0,242,254,0.3)]">Launch NEXORA AI</Link>
        </nav>
      </header>

      <main className="relative mx-auto max-w-6xl px-5 pb-20">
        {/* Hero */}
        <section className="flex flex-col items-center pt-14 text-center">
          <p className="text-xs uppercase tracking-[0.22em] text-[#00f2fe]/80">Crafted by Swiftsite Studio</p>
          <div className="mt-8 flex justify-center">
            <span className="relative grid place-items-center">
              <span className="neon-halo absolute h-[150px] w-[150px] rounded-full bg-[radial-gradient(closest-side,rgba(0,242,254,0.3),rgba(157,78,221,0.25),transparent)] blur-xl" />
              <Mark size={124} glow />
            </span>
          </div>
          <h1 className="mt-8 max-w-3xl font-display text-4xl font-medium leading-[1.1] tracking-[-0.03em] sm:text-5xl md:text-[56px]">
            Got something on <span className="grad-text">your mind?</span>
            <br className="hidden sm:block" /> Let&apos;s chat.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/55">
            NEXORA AI is a futuristic chat workspace for ideas, drafts, plans, and late-night problems.
            Real AI from the first message — English ya Roman Urdu — bina kisi API key ke.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to="/chat" className="group inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-6 text-sm font-medium text-[#07090e] shadow-[0_0_36px_rgba(157,78,221,0.4)]">
              Launch NEXORA AI
              <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
            </Link>
            <Link to="/chat" className="inline-flex h-12 items-center rounded-full border border-white/15 px-6 text-sm text-white/85 hover:bg-white/[0.05]">
              Start Chatting
            </Link>
          </div>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            {BADGES.map((badge) => (
              <span key={badge.label} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12px] text-white/60">
                <badge.icon size={13} className="text-[#00f2fe]" />
                {badge.label}
              </span>
            ))}
          </div>
        </section>

        {/* Live preview card */}
        <section className="mx-auto mt-16 max-w-4xl">
          <div className="glass relative overflow-hidden rounded-[28px] p-5 shadow-[0_0_60px_rgba(157,78,221,0.18)] sm:p-7">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.18em] text-white/35">Live preview</p>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[11px] text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" />
                Free mode active
              </span>
            </div>
            <div className="mt-5 space-y-3">
              <div className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl rounded-br-md border border-white/8 bg-white/[0.06] px-4 py-2.5 text-[14px] leading-6">
                  Mera ek personal project plan kar do — idea se launch tak.
                </p>
              </div>
              <div className="flex gap-2.5">
                <Mark size={26} />
                <p className="max-w-[85%] rounded-2xl rounded-bl-md border border-[#00f2fe]/15 bg-[#00f2fe]/[0.06] px-4 py-2.5 text-[14px] leading-6 text-white/90">
                  Jee bilkul! Pehle bataiye idea kya hai — phir main roadmap banati hoon: is hafte ka kaam, non-goals, aur launch tak ke steps. English mein bhi chal sakta hai, aap ki marzi.
                </p>
              </div>
              <div className="flex gap-2 overflow-x-auto pt-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                {[Rocket, Mail, List, Lightbulb, GraduationCap, Wrench].map((Icon, i) => (
                  <span key={i} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11.5px] text-white/50">
                    <Icon size={12} className="text-[#9d4edd]" />
                    Quick prompt {i + 1}
                  </span>
                ))}
              </div>
            </div>
            <Link to="/chat" className="group mt-6 inline-flex items-center gap-1.5 text-sm text-[#00f2fe]">
              Try it live now — no sign-up needed
              <ChevronRight size={14} className="transition group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>

        {/* Features */}
        <section className="mt-20">
          <div className="flex items-center gap-2">
            <Brain size={16} className="text-[#9d4edd]" />
            <p className="text-xs uppercase tracking-[0.18em] text-white/35">What NEXORA does</p>
          </div>
          <h2 className="mt-3 font-display text-3xl tracking-tight">Six ways to start the conversation</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="group rounded-3xl border border-white/10 bg-white/[0.02] p-5 backdrop-blur-md transition hover:border-[#00f2fe]/25 hover:shadow-[0_0_28px_rgba(0,242,254,0.12)]">
                <feature.icon size={20} className={feature.color} />
                <h3 className="mt-3 font-display text-lg">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-white/50">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Dual engine */}
        <section className="mt-20 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-[#00f2fe]/20 bg-[#00f2fe]/[0.04] p-6">
            <div className="flex items-center gap-2">
              <Globe2 size={17} className="text-[#00f2fe]" />
              <h3 className="font-display text-xl">Mode A — Free for everyone</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-white/55">
              Real AI replies through the open Mistral endpoint. Zada se zada free conversation — no key, no sign-up, no catch. Casual visitors start chatting in one click.
            </p>
          </div>
          <div className="rounded-3xl border border-[#9d4edd]/25 bg-[#9d4edd]/[0.06] p-6">
            <div className="flex items-center gap-2">
              <Bot size={17} className="text-[#9d4edd]" />
              <h3 className="font-display text-xl">Mode B — Pro Gemini</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-white/55">
              Paste your Google Gemini API key in the owner console and chat switches straight to Gemini 1.5 Flash — with your own persona instructions and voice settings.
            </p>
          </div>
        </section>

        {/* Studio credibility */}
        <section className="mt-20 rounded-[28px] border border-white/10 bg-white/[0.02] p-6 sm:p-8">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-white/35">Who made this</p>
              <h2 className="mt-2 font-display text-2xl">NEXORA AI is crafted by {creator}</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/50">
                Swiftsite Studio builds calm, premium AI products. NEXORA is its flagship assistant — bilingual, installable, and free to start.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-300/10 px-3.5 py-1.5 text-xs text-cyan-100">
                <ShieldCheck size={13} />
                Studio-built & supported
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-400/10 px-3.5 py-1.5 text-xs text-violet-100">
                <Sparkles size={13} />
                Owned by sswiftsite@gmail.com
              </span>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mt-20 text-center">
          <h2 className="font-display text-3xl tracking-tight">The mind behind your next idea.</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/50">Open the workspace and send the first message — it costs nothing and needs no key.</p>
          <Link to="/chat" className="group mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-7 text-sm font-medium text-[#07090e] shadow-[0_0_36px_rgba(0,242,254,0.35)]">
            Start Chatting
            <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
          </Link>
        </section>
      </main>

      <footer className="relative border-t border-white/8 px-5 py-6 text-center text-xs text-white/40">
        <span className="inline-flex items-center gap-2">
          <span className="studio-dot h-1.5 w-1.5 rounded-full bg-[#00f2fe]" />
          Crafted by Swiftsite Studio
        </span>
      </footer>
    </div>
  );
}

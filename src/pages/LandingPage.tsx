import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, GraduationCap, Lightbulb, List, Mail, Rocket, Wrench } from 'lucide-react';
import Logo from '../components/Logo';

const PREVIEW = [
  { title: 'Personal Project', icon: Rocket, color: 'text-violet-300' },
  { title: 'Generate an Email', icon: Mail, color: 'text-emerald-300' },
  { title: 'Summarize', icon: List, color: 'text-sky-300' },
  { title: 'Creative Brainstorm', icon: Lightbulb, color: 'text-amber-200' },
  { title: 'Learn Something New', icon: GraduationCap, color: 'text-pink-300' },
  { title: 'Solve a Problem', icon: Wrench, color: 'text-cyan-300' },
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
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2"><Logo size={36} /><span className="font-display text-lg">NEXORA AI</span></div>
        <div className="flex items-center gap-2">
          <Link to="/login" className="rounded-full px-3 py-2 text-sm text-white/70 hover:text-white">Sign in</Link>
          <Link to="/chat" className="rounded-full bg-white px-4 py-2 text-sm text-black">Launch NEXORA AI</Link>
        </div>
      </header>
      <main className="relative mx-auto max-w-6xl px-5 pb-20 pt-10">
        <p className="text-xs uppercase tracking-[0.18em] text-cyan-100/70">Crafted by Swiftsite Studio</p>
        <h1 className="mt-4 max-w-3xl font-display text-5xl leading-[1.05] tracking-tight sm:text-6xl">NEXORA AI — a private mind for the work you actually ship.</h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-white/55">A premium workspace for drafts, plans, and late-night problems. English or Roman Urdu. No API key required to start.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/chat" className="inline-flex h-12 items-center rounded-full bg-gradient-to-br from-cyan-300 to-violet-500 px-5 text-sm font-medium text-black">Launch NEXORA AI</Link>
          <Link to="/chat" className="inline-flex h-12 items-center rounded-full border border-white/15 px-5 text-sm">Get Started</Link>
          <Link to="/chat" className="inline-flex h-12 items-center rounded-full border border-white/10 px-5 text-sm text-white/70">Try Free</Link>
        </div>
        <section className="mt-14 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-xs uppercase tracking-[0.16em] text-white/35">Who made this</p>
          <h2 className="mt-2 font-display text-2xl">Created by {creator}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">Swiftsite Studio built NEXORA AI. This page is the website. The assistant opens inside it. Chat history stays private to the signed-in account. Replies run in free mode without an API key. A live Gemini connection is not active in this deployment.</p>
        </section>
        <section className="mt-16 grid gap-4 md:grid-cols-3">
          {[
            ['Private chats', 'Every conversation stays on your account. History, folders, and library are yours.'],
            ['Two languages', 'Speak English or everyday Roman Urdu. NEXORA answers in the same voice.'],
            ['Free to open', 'Casual visitors can chat without pasting an API key.'],
          ].map(([title, body]) => (
            <article key={title} className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-md">
              <h2 className="font-display text-xl">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-white/55">{body}</p>
            </article>
          ))}
        </section>
        <section className="mt-12 rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-md sm:p-8">
          <p className="text-xs uppercase tracking-[0.16em] text-white/35">Live capabilities</p>
          <h2 className="mt-2 font-display text-3xl">What you can ask the moment you launch</h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PREVIEW.map((item) => (
              <div key={item.title} className="flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.03] px-4 py-3">
                <item.icon size={16} className={item.color} />
                <span className="flex-1 text-sm">{item.title}</span>
                <ChevronRight size={14} className="text-white/35" />
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="relative border-t border-white/8 px-5 py-6 text-center text-xs text-white/40">
        <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(103,232,249,0.9)]" />Crafted by Swiftsite Studio</span>
      </footer>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { signInWithGoogle } from '../lib/googleAuth';
import supabase, { isSupabaseConfigured } from '../lib/supabase';

export default function LoginPage() {
  const { user, loading } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot' | 'reset'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [inviteNote, setInviteNote] = useState('');

  useEffect(() => {
    if (window.location.hash.includes('type=recovery')) setMode('reset');
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('reset');
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const token = params.get('invite');
    if (!token) return;
    fetch(`/api/invites?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.email) {
          setEmail(data.email);
          setMode('up');
          setInviteNote(`${data.fromName} invited you to NEXORA.`);
        }
      })
      .catch(() => {});
  }, [params]);

  if (!loading && user && mode !== 'reset') return <Navigate to="/chat" replace />;

  function validate() {
    const next: Record<string, string> = {};
    if (mode === 'up' && name.trim().length < 2) next.name = 'Add your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid email.';
    if (password.length < 6) next.password = 'Use at least 6 characters.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrors({ email: 'Enter a valid email.' });
      return;
    }
    setBusy(true);
    try {
      if (!supabase) throw new Error('Sign-in is not configured in this deployment.');
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login` });
      if (error) throw error;
      push('If that account exists, a reset link is on its way. The new password is chosen by you, not stored in the app.');
      setMode('in');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not send reset email', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setErrors({ password: 'Use at least 6 characters.' });
      return;
    }
    setBusy(true);
    try {
      if (!supabase) throw new Error('Sign-in is not configured in this deployment.');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword('');
      setMode('in');
      push('Password updated. Sign in with the new one.');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Could not update password', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      if (!supabase) throw new Error('Sign-in is not configured in this deployment.');
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (error) throw error;
        if (!data.session) {
          const sign = await supabase.auth.signInWithPassword({ email, password });
          if (sign.error) {
            push('Account created. Confirm the email if your project requires it, then sign in.');
            setMode('in');
            return;
          }
        }
        push('Welcome to NEXORA');
        navigate('/chat');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate('/chat');
      }
    } catch (err) {
      push(err instanceof Error ? err.message : 'Authentication failed', 'err');
    } finally {
      setBusy(false);
    }
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="grid h-app place-items-center bg-[#07090e] px-6 text-white">
        <div className="max-w-md text-center">
          <Logo size={64} glow className="mx-auto" />
          <h1 className="mt-6 font-display text-2xl tracking-tight">Sign-in is not configured here</h1>
          <p className="mt-2 text-sm leading-6 text-white/50">
            This deployment has no Supabase variables, so accounts are unavailable.
            NEXORA still works in guest mode — chat freely, history stays in this browser.
          </p>
          <button onClick={() => navigate('/chat')} className="mt-6 h-11 rounded-full bg-gradient-to-br from-[#00f2fe] to-[#9d4edd] px-6 text-sm font-medium text-[#07090e]">
            Continue as guest
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-app overflow-y-auto bg-[#07090e] text-white">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col justify-center px-4 py-10 lg:flex-row lg:items-center lg:gap-16">
        <div className="mb-10 hidden max-w-md flex-1 lg:block">
          <Logo size={72} glow />
          <h1 className="mt-6 font-display text-4xl tracking-[-0.04em]">Think with NEXORA.</h1>
          <p className="mt-3 text-[15px] leading-7 text-white/50">A quiet workspace for drafts, plans, summaries, and the problems you do not want to hold alone.</p>
          <p className="mt-8 inline-flex items-center gap-2 text-xs text-white/40"><span className="h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(103,232,249,0.9)]" />Crafted by Swiftsite Studio</p>
          <ul className="mt-6 space-y-2 text-sm text-white/55">
            <li>Persistent chats, folders, and a library you own.</li>
            <li>Voice, files, and a composer that stays out of the way.</li>
            <li>Plans and usage you can actually inspect.</li>
          </ul>
        </div>
        <div className="mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-[#0d1119] p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <Logo size={36} />
            <span className="font-display text-lg">NEXORA AI</span>
          </div>
          <h2 className="font-display text-2xl tracking-tight">{mode === 'forgot' ? 'Reset password' : mode === 'reset' ? 'Choose a new password' : mode === 'in' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="mt-1 text-sm text-white/45">{inviteNote || (mode === 'in' ? 'Sign in to continue your conversations.' : 'A workspace is created when you sign in.')}</p>
          <form onSubmit={mode === 'forgot' ? sendReset : mode === 'reset' ? saveNewPassword : onSubmit} className="mt-6 space-y-3">
            {mode === 'up' && (
              <Field label="Name" error={errors.name}>
                <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Avery Chen" autoComplete="name" />
              </Field>
            )}
            <Field label="Email" error={errors.email}>
              <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="you@studio.com" type="email" autoComplete="email" />
            </Field>
            {mode !== 'forgot' && (
            <Field label="Password" error={errors.password}>
              <div className="relative">
                <input value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} placeholder="••••••••" type={show ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40" onClick={() => setShow((v) => !v)} aria-label="Toggle password">
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            )}
            <button disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-medium text-black disabled:opacity-60">
              {busy && <Loader2 size={16} className="animate-spin" />}
              {mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Save new password' : mode === 'in' ? 'Sign in' : 'Create account'}
            </button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-white/30">
            <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
          </div>
          <button type="button" onClick={() => signInWithGoogle('NEXORA AI')} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] text-sm hover:bg-white/[0.06]">
            <span className="grid h-5 w-5 place-items-center rounded-full border border-white/20 text-[11px] font-semibold">G</span>
            Continue with Google
          </button>
          {mode === 'in' && <button type="button" className="mt-3 w-full text-center text-sm text-white/50 hover:text-white" onClick={() => { setMode('forgot'); setErrors({}); }}>Forgot password?</button>}
          <button className="mt-4 w-full text-center text-sm text-white/50 hover:text-white" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErrors({}); }}>
            {mode === 'in' ? 'Need an account? Sign up' : 'Back to sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputCls = 'h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-sm outline-none focus:border-white/25';

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-white/45">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-rose-300">{error}</span>}
    </label>
  );
}

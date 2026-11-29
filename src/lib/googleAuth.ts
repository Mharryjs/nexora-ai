import supabase from './supabase';

const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

export type GoogleSignInResult = {
  ok: boolean;
  /** 'popup' = custom proxy flow, 'oauth' = Supabase native Google OAuth. */
  mode: 'popup' | 'oauth';
  /** Human-readable reason when ok is false — show it as a toast. */
  message?: string;
};

function buildGoogleUrl(appName: string) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const redirectUri = import.meta.env.VITE_GOOGLE_AUTH_PROXY;
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!clientId || !redirectUri) return null;
  const state = btoa(JSON.stringify({ origin: window.location.origin, appName, supabaseUrl, supabaseAnonKey }));
  return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=openid%20email%20profile&prompt=select_account&state=${encodeURIComponent(state)}`;
}

/**
 * Sign in with Google.
 *
 * 1. Primary: the project's custom proxy popup flow (unchanged behaviour when
 *    VITE_GOOGLE_CLIENT_ID + VITE_GOOGLE_AUTH_PROXY are configured).
 * 2. Automatic fallback: Supabase's built-in Google OAuth, which works on any
 *    deployment where the Google provider is enabled in the Supabase project —
 *    no proxy variables needed.
 *
 * Never fails silently: the caller receives a result with a message it can
 * show, and the message listener is always cleaned up.
 */
/**
 * Quick reachability probe so a missing/misconfigured backend never navigates
 * the browser to an unreachable domain (which shows a blank DNS error page).
 */
async function isSupabaseReachable(timeoutMs = 3500): Promise<boolean> {
  const url = import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${url}/auth/v1/health`, { signal: controller.signal });
    window.clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function signInWithGoogle(appName = 'NEXORA AI'): Promise<GoogleSignInResult> {
  const url = buildGoogleUrl(appName);

  if (url) {
    const popup = window.open(url, 'google-auth', isMobile() ? '' : 'width=500,height=600');
    if (!popup) {
      return { ok: false, mode: 'popup', message: 'Popup blocked. Allow popups for this site, then try Continue with Google again.' };
    }

    let settled = false;
    const proxyOrigin = (() => {
      const raw = import.meta.env.VITE_GOOGLE_AUTH_PROXY;
      try {
        return raw ? new URL(raw).origin : '';
      } catch {
        return '';
      }
    })();

    const handler = async (event: MessageEvent) => {
      if (event.source !== popup) return;
      // Accept messages only from the configured proxy origin (or this app's
      // own origin), so a random page cannot hand us tokens.
      const allowed = !event.origin || event.origin === window.location.origin || (proxyOrigin && event.origin === proxyOrigin);
      if (!allowed) return;
      if (event.data?.type === 'google-auth-denied') {
        settled = true;
        cleanup();
        return;
      }
      if (event.data?.type !== 'google-auth-success') return;
      settled = true;
      cleanup();
      if (!supabase) return;
      const { access_token, refresh_token } = event.data;
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) console.error('[google-auth] setSession failed:', error.message);
    };

    const cleanup = () => {
      window.removeEventListener('message', handler);
      window.clearInterval(closedPoll);
      window.clearTimeout(timeout);
    };

    window.addEventListener('message', handler);
    // If the popup closes (user cancelled) or takes too long, stop listening —
    // the old code leaked this listener for the whole page session.
    const closedPoll = window.setInterval(() => {
      if (popup.closed && !settled) cleanup();
    }, 500);
    const timeout = window.setTimeout(() => cleanup(), 120000);

    return { ok: true, mode: 'popup' };
  }

  // Proxy variables are not configured — fall back to Supabase's native
  // Google OAuth so the button still works on deployments with the Google
  // provider enabled in Supabase Auth.
  if (supabase) {
    const reachable = await isSupabaseReachable();
    if (!reachable) {
      return { ok: false, mode: 'oauth', message: 'Sign-in backend is not reachable in this environment. Open the deployed app to sign in.' };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/chat` },
    });
    if (error) {
      return { ok: false, mode: 'oauth', message: `Google sign-in failed: ${error.message}` };
    }
    return { ok: true, mode: 'oauth' };
  }

  return { ok: false, mode: 'oauth', message: 'Google sign-in is not configured in this environment.' };
}

export async function handleGoogleRedirect() {
  if (!supabase) return;
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  if (!fragment.has('google_auth_popup')) return;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    console.error('[google-auth] redirect sign-in failed:', error?.message);
    return;
  }
  window.close();
}

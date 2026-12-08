import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface AuthConfig { url: string; key: string }

export async function signOutCurrentSession(client: SupabaseClient) {
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("logout_remote_failed");
}

/** Construct only in the browser; never share a user session in an SSR singleton. */
export function createAuthClient(config: AuthConfig, request?: typeof fetch, storage?: Storage) {
  return createClient(config.url, config.key, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      persistSession: Boolean(storage),
      storage,
      autoRefreshToken: true,
    },
    global: request ? { fetch: request } : undefined,
  });
}

/**
 * Keeps the short-lived PKCE verifier available to every tab in this browser while the
 * session itself stays in the tab that signed in. Email recovery links commonly open in a
 * new tab, and a verifier stuck in the requesting tab's sessionStorage can never complete
 * the code exchange there. A verifier alone is not a credential; the single-use code from
 * the email is still required.
 */
export function createAuthStorage(local: Storage = window.localStorage,
  session: Storage = window.sessionStorage): Storage {
  const store = (key: string) => key.endsWith("-code-verifier") ? local : session;
  return {
    get length() { return local.length + session.length; },
    clear() { for (const key of verifierKeys(local)) local.removeItem(key);
      for (const key of verifierKeys(session)) session.removeItem(key); },
    getItem: key => store(key).getItem(key),
    key: index => [...verifierKeys(local), ...sessionKeys(session)][index] ?? null,
    removeItem: key => { store(key).removeItem(key); },
    setItem: (key, value) => { store(key).setItem(key, value); },
  };
}
function verifierKeys(storage: Storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => Boolean(key) && key!.endsWith("-code-verifier"));
}
function sessionKeys(storage: Storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => Boolean(key));
}

export function safeReturnPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  try {
    const decoded = decodeURIComponent(value);
    if (/[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith("//")) return fallback;
    const url = new URL(value, "https://grabmefood.invalid");
    if (url.origin !== "https://grabmefood.invalid" || decodeURIComponent(url.pathname).startsWith("/tai-khoan")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}

export async function finishAuthCallback(client: SupabaseClient, search: string) {
  const params = new URLSearchParams(search);
  const code = params.get("code");
  if (params.has("error") || !code) throw new Error("callback_failed");
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.session) throw new Error("callback_failed");
  const verified = await client.auth.getUser();
  if (verified.error || !verified.data.user) {
    await client.auth.signOut({ scope: "local" });
    throw new Error("callback_failed");
  }
  return data.session;
}

/**
 * Email links configured with {{ .TokenHash }} carry no PKCE verifier, so they work in any
 * browser or device. The token is single-use and is verified by Supabase Auth itself.
 */
export async function finishRecoveryToken(client: SupabaseClient, tokenHash: string) {
  const { data, error } = await client.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
  if (error || !data.session) throw new Error("callback_failed");
  const verified = await client.auth.getUser();
  if (verified.error || !verified.data.user) {
    await client.auth.signOut({ scope: "local" });
    throw new Error("callback_failed");
  }
  return data.session;
}

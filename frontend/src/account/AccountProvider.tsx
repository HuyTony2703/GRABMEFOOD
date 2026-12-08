import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createAuthClient, createAuthStorage, finishAuthCallback, finishRecoveryToken, signOutCurrentSession } from "./authClient";
import { privateRequest } from "./privateApi";

export interface AccountState {
  status: "loading" | "anonymous" | "signed-in" | "error";
  client: SupabaseClient | null;
  userId?: string;
  userEmail?: string;
  userMeta?: Record<string, unknown>;
  isAdmin?: boolean;
  storageOrigin?: string;
  callbackFailed?: boolean;
  recovery?: boolean;
  request: <T>(path: string, options?: RequestInit) => Promise<T | null>;
  logout: () => Promise<void>;
}
const initial: AccountState = { status: "loading", client: null,
  request: async () => { throw new Error("access_denied"); }, logout: async () => {} };
export const AccountContext = createContext<AccountState>(initial);
export const useAccount = () => useContext(AccountContext);

// Browser-only initialization survives StrictMode remount without exchanging an OAuth code twice.
let initialization: ReturnType<typeof initialize> | undefined;
async function initialize() {
  const response = await fetch("/api/client-config", { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("auth_not_configured");
  const config = await response.json();
  const client = createAuthClient(config, undefined, createAuthStorage());
  const storageOrigin: string = config.url;
  let callbackFailed = false;
  let recovery = false;
  const params = new URLSearchParams(window.location.search);
  const tokenHash = params.get("token_hash");
  const onAccountRoute = window.location.pathname.startsWith("/tai-khoan/");
  if (onAccountRoute && tokenHash && params.get("type") === "recovery") {
    try {
      await finishRecoveryToken(client, tokenHash);
      recovery = window.location.pathname.endsWith("/khoi-phuc");
    }
    catch { callbackFailed = true; }
    finally {
      for (const key of ["token_hash", "type"]) params.delete(key);
      window.history.replaceState(null, "", window.location.pathname +
        (params.toString() ? `?${params}` : ""));
    }
  } else if (onAccountRoute && window.location.search.includes("code=")) {
    try {
      await finishAuthCallback(client, window.location.search);
      recovery = window.location.pathname.endsWith("/khoi-phuc");
    }
    catch { callbackFailed = true; }
    finally {
      const url = new URL(window.location.href);
      url.searchParams.delete("code");
      url.searchParams.delete("sb_flow_id");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }
  return { client, storageOrigin, callbackFailed, recovery };
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(initial);
  const session = useRef<Session | null>(null);
  const generation = useRef(0);
  useEffect(() => {
    let live = true;
    let unsubscribe: (() => void) | undefined;
    (initialization ??= initialize()).then(async ({ client, storageOrigin, callbackFailed, recovery }) => {
      if (!live) return;
      const request: AccountState["request"] = async (path, options) => {
        const epoch = generation.current;
        const { data, error } = await client.auth.getSession();
        if (error || !data.session || epoch !== generation.current) throw new Error("access_denied");
        try {
          return await privateRequest(path, data.session.access_token,
            () => live && epoch === generation.current, options);
        } catch (e) {
          if (e instanceof Error && e.message === "access_denied") {
            generation.current++;
            session.current = null;
            setState(s => ({ ...s, status: "anonymous", recovery: false,
              userId: undefined, userEmail: undefined, userMeta: undefined, isAdmin: false }));
            await client.auth.signOut({ scope: "local" });
          }
          throw e;
        }
      };
      const publish = (next: Session | null) => {
        if (!live) return;
        if (session.current?.user.id !== next?.user.id || !next) generation.current++;
        session.current = next;
        setState(previous => ({ status: next ? "signed-in" : "anonymous", client, storageOrigin, callbackFailed,
          recovery: next ? recovery : false, userId: next?.user.id,
          userEmail: next?.user.email, userMeta: next?.user.user_metadata, request,
          isAdmin: Boolean(next && previous.userId === next.user.id && previous.isAdmin),
          logout: async () => {
            generation.current++;
            session.current = null;
            setState(s => ({ ...s, status: "anonymous", recovery: false,
              userId: undefined, userEmail: undefined, userMeta: undefined, isAdmin: false }));
            try { await signOutCurrentSession(client); } catch {
              await client.auth.signOut({ scope: "local" });
              throw new Error("logout_remote_failed");
            }
          } }));
      };
      const { data: subscription } = client.auth.onAuthStateChange((_event, next) => publish(next));
      unsubscribe = () => subscription.subscription.unsubscribe();
      const { data } = await client.auth.getSession();
      if (data.session) {
        const verified = await client.auth.getUser();
        if (verified.error) { await client.auth.signOut({ scope: "local" }); publish(null); return; }
      }
      publish(data.session);
    }).catch(() => { if (live) setState({ ...initial, status: "error" }); });
    return () => { live = false; unsubscribe?.(); };
  }, []);

  const { client, status, userId } = state;
  useEffect(() => {
    if (status !== "signed-in" || !userId || typeof client?.from !== "function") return;
    let live = true;
    const epoch = generation.current;
    void (async () => {
      let isAdmin = false;
      try {
        const result = await client.from("account_states").select("is_admin").eq("user_id", userId).maybeSingle();
        if (result.error) {
          // The current schema protects account_states and exposes the active-admin RPC.
          const { data, error } = await client.rpc("is_admin", {});
          isAdmin = !error && data === true;
        } else {
          isAdmin = Boolean(result.data?.is_admin);
        }
      } catch { isAdmin = false; }
      if (live && generation.current === epoch) {
        setState(previous => previous.status === "signed-in" && previous.userId === userId
          ? { ...previous, isAdmin } : previous);
      }
    })();
    return () => { live = false; };
  }, [client, status, userId]);
  return <AccountContext.Provider value={state}>{children}</AccountContext.Provider>;
}

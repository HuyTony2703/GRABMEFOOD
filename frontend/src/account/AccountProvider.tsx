import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createAuthClient, createAuthStorage, finishAuthCallback, finishRecoveryToken, signOutCurrentSession } from "./authClient";
import { privateRequest } from "./privateApi";

export interface AccountState {
  status: "loading" | "anonymous" | "signed-in" | "error";
  client: SupabaseClient | null;
  userId?: string;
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
let initialization: Promise<{ client: SupabaseClient; callbackFailed: boolean; recovery: boolean }> | undefined;
async function initialize() {
  const response = await fetch("/api/client-config", { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("auth_not_configured");
  const client = createAuthClient(await response.json(), undefined, createAuthStorage());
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
  return { client, callbackFailed, recovery };
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(initial);
  const session = useRef<Session | null>(null);
  const generation = useRef(0);
  useEffect(() => {
    let live = true;
    let unsubscribe: (() => void) | undefined;
    (initialization ??= initialize()).then(async ({ client, callbackFailed, recovery }) => {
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
            setState(s => ({ ...s, status: "anonymous", recovery: false, userId: undefined }));
            await client.auth.signOut({ scope: "local" });
          }
          throw e;
        }
      };
      const publish = (next: Session | null) => {
        if (!live) return;
        if (session.current?.user.id !== next?.user.id || !next) generation.current++;
        session.current = next;
        setState({ status: next ? "signed-in" : "anonymous", client, callbackFailed,
          recovery: next ? recovery : false, userId: next?.user.id, request,
          logout: async () => {
            generation.current++;
            session.current = null;
            setState(s => ({ ...s, status: "anonymous", recovery: false, userId: undefined }));
            try { await signOutCurrentSession(client); } catch {
              await client.auth.signOut({ scope: "local" });
              throw new Error("logout_remote_failed");
            }
          } });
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
  return <AccountContext.Provider value={state}>{children}</AccountContext.Provider>;
}

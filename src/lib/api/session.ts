"use client";

/**
 * Who is signed in. Components read `user` and `ready`; `ready` stays false until the session
 * has been checked, so pages can avoid flashing a signed-out state.
 *
 * Sign-in itself is Better Auth (src/lib/auth.ts, cookie on this origin). SessionBridge
 * (components/shell) watches that session and calls `adopt` with its token; the token is what
 * edity_backend accepts as `Authorization: Bearer …`, and `user` is the backend's view of the
 * account (role, creator profile, status, credits).
 */
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { selectDraftOwner } from "../editor/persist";
import { useEditor } from "../editor/store";
import { useIntake } from "../studio/intake";
import { authClient } from "../auth-client";
import { SIGNED_OUT_EVENT, api, getToken, quietly, setToken } from "./client";
import type { CreatorMemory, CreatorProfile, CreditSummary, User } from "./types";
import type { StyleDNA } from "../ai/reference";
import type { UserPreferences } from "../ai/contracts";

type Me = { user: User; creator?: CreatorProfile; welcomeCredits?: number };

interface SessionState {
  ready: boolean;
  user: User | null;
  creator: CreatorProfile | null;
  /** set once, right after a new account got its free credits (the header says so) */
  welcomeCredits: number | null;
  /** the Better Auth session changed: `token` is its token, or null when signed out */
  adopt: (token: string | null) => Promise<void>;
  /** checks the stored token against the server (used when the session could not be read) */
  hydrate: () => Promise<void>;
  /** reads the balance again (after AI work) */
  refreshCredits: () => Promise<void>;
  signOut: () => Promise<void>;
  setProfile: (user: User, creator?: CreatorProfile | null) => void;
  dismissWelcome: () => void;
}

let adopted: string | null | undefined;
let loading: Promise<void> | null = null;
let revision = 0;

export const useSession = create<SessionState>((set, get) => {
  const load = () =>
    (loading ??= (async () => {
      const request = revision;
      try {
        const me = await api<Me>("/v1/auth/me");
        if (request !== revision) return;
        set((s) => ({ user: me.user, creator: me.creator ?? null, ready: true, welcomeCredits: me.welcomeCredits ?? s.welcomeCredits }));
      } catch (e) {
        if (request !== revision) return;
        if ((e as { status?: number }).status === 401) setToken(null);
        set({ user: null, creator: null, ready: true });
      } finally {
        if (request === revision) loading = null;
      }
    })());
  return {
    ready: false,
    user: null,
    creator: null,
    welcomeCredits: null,
    adopt: async (token) => {
      if (token === adopted && get().ready) {
        // the same session is still being read (the bridge got here first): wait for it
        if (loading) await loading;
        return;
      }
      if (adopted !== token) {
        revision++;
        loading = null;
        if (token && get().ready) set({ ready: false });
      }
      adopted = token;
      setToken(token);
      if (!token) {
        set({ user: null, creator: null, ready: true });
        return;
      }
      await load();
    },
    hydrate: async () => {
      if (!getToken()) {
        set({ ready: true });
        return;
      }
      await load();
    },
    refreshCredits: async () => {
      if (!getToken() || !get().user) return;
      const request = revision;
      try {
        const c = await api<CreditSummary>("/v1/credits");
        if (request !== revision) return;
        set((s) => (s.user ? { user: { ...s.user, credits: c.credits, status: c.status } } : {}));
      } catch {
        /* the balance shown is a little old: the next AI call checks the real one */
      }
    },
    signOut: async () => {
      // ends the session on the server, so the token stops working everywhere it was copied
      await authClient.signOut().catch(() => undefined);
      revision++;
      loading = null;
      adopted = null;
      setToken(null);
      set({ user: null, creator: null, welcomeCredits: null });
    },
    setProfile: (user, creator) => set({ user, creator: creator ?? null }),
    dismissWelcome: () => set({ welcomeCredits: null }),
  };
});

// Switch before any new editor effect can load the previous owner's undo history,
// media or clipboard. In-flight saves retain the store captured by the old editor.
useSession.subscribe((state, previous) => {
  if (state.user?.id === previous.user?.id) return;
  selectDraftOwner(state.user?.id ?? null);
  useEditor.setState(useEditor.getInitialState(), true);
  useIntake.setState(useIntake.getInitialState(), true);
});

/**
 * True when AI calls can be made as someone. Right after signing in, this tab may not have caught
 * up with the new session yet, so Better Auth is asked directly before answering no.
 */
export async function ensureSignedIn(): Promise<boolean> {
  if (getToken() && useSession.getState().user) return true;
  try {
    const { data } = await authClient.getSession();
    const token = data?.session?.token ?? null;
    await useSession.getState().adopt(token);
    return !!token && !!useSession.getState().user;
  } catch {
    return !!getToken();
  }
}

// the server rejected the stored token (see api()): the header and pages show signed out
if (typeof window !== "undefined") window.addEventListener(SIGNED_OUT_EVENT, () => useSession.setState({ user: null, creator: null }));

/**
 * Whether this browser holds a session token, kept current on sign-in/out (this tab or another).
 * Pages without the account button never hydrate the session, so this reads the token itself.
 * The server render assumes signed in, so no sign-in notice flashes before the check.
 */
export function useSignedIn(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const off = useSession.subscribe(onChange);
      window.addEventListener("storage", onChange);
      window.addEventListener(SIGNED_OUT_EVENT, onChange);
      return () => {
        off();
        window.removeEventListener("storage", onChange);
        window.removeEventListener(SIGNED_OUT_EVENT, onChange);
      };
    },
    () => !!getToken(),
    () => true,
  );
}

/* ---------------- memory helpers (silent when signed out) ---------------- */
const signedIn = () => !!getToken() && !!useSession.getState().user;

export function rememberEdit(preferences: UserPreferences | null | undefined, summary: string) {
  if (!signedIn()) return;
  quietly(api("/v1/me/memory/edits", { body: { preferences: preferences ?? undefined, summary } }));
}

export function rememberRequest(text: string) {
  if (!signedIn()) return;
  quietly(api("/v1/me/memory/events", { body: { kind: "revise", text } }));
}

export async function rememberStyle(dna: StyleDNA, sourceName: string, makeDefault = false): Promise<CreatorMemory | null> {
  if (!signedIn()) return null;
  try {
    return await api<CreatorMemory>("/v1/me/memory/styles", { body: { dna, sourceName, makeDefault } });
  } catch {
    return null;
  }
}

export function loadMemory(): Promise<CreatorMemory> {
  return api<CreatorMemory>("/v1/me/memory");
}

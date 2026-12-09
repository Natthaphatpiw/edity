"use client";

/**
 * Who is signed in (demo sign-in for now). Components read `user` and `ready`;
 * `ready` stays false until the stored token has been checked, so pages can avoid
 * flashing a signed-out state.
 */
import { create } from "zustand";
import { api, getToken, quietly, setToken } from "./client";
import type { CreatorMemory, CreatorProfile, Role, Session, User } from "./types";
import type { StyleDNA } from "../ai/reference";
import type { UserPreferences } from "../ai/contracts";

interface SessionState {
  ready: boolean;
  user: User | null;
  creator: CreatorProfile | null;
  hydrate: () => Promise<void>;
  signIn: (input: { name: string; email: string; role: Role }) => Promise<User>;
  signOut: () => Promise<void>;
  setProfile: (user: User, creator?: CreatorProfile | null) => void;
}

let hydrating: Promise<void> | null = null;

export const useSession = create<SessionState>((set) => ({
  ready: false,
  user: null,
  creator: null,
  hydrate: () => {
    hydrating ??= (async () => {
      if (!getToken()) {
        set({ ready: true });
        return;
      }
      try {
        const me = await api<{ user: User; creator?: CreatorProfile }>("/v1/auth/me");
        set({ user: me.user, creator: me.creator ?? null, ready: true });
      } catch (e) {
        if ((e as { status?: number }).status === 401) setToken(null);
        set({ user: null, creator: null, ready: true });
      }
    })();
    return hydrating;
  },
  signIn: async (input) => {
    const s = await api<Session>("/v1/auth/demo", { body: input });
    setToken(s.token);
    const me = await api<{ user: User; creator?: CreatorProfile }>("/v1/auth/me");
    set({ user: me.user, creator: me.creator ?? null, ready: true });
    return me.user;
  },
  signOut: async () => {
    quietly(api("/v1/auth/logout", { method: "POST" }));
    setToken(null);
    set({ user: null, creator: null });
  },
  setProfile: (user, creator) => set({ user, creator: creator ?? null }),
}));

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

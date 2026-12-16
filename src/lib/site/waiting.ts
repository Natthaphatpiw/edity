"use client";

/**
 * How many things wait for the signed-in person on each side of Edity, read from the two
 * overview endpoints the workspaces already use (no extra backend work):
 *   Creator Hub : orders where the creator has the next move (send a draft, fix it, post)
 *   employer    : orders where the employer has the next move (pay, check a draft, confirm a
 *                 post) plus offers on their open job posts that have no answer yet
 *
 * Asked for when a page opens, never on a timer, and at most once a minute per account.
 */
import { useEffect } from "react";
import { create } from "zustand";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { EmployerOverview, HubOverview } from "@/lib/api/types";

const FRESH_MS = 60_000;

interface WaitingState {
  hub: number;
  /** employerOrders + employerOffers */
  employer: number;
  employerOrders: number;
  employerOffers: number;
  /** the account the numbers belong to, and when they were read */
  userId: string | null;
  at: number;
  load: (userId: string | null, force?: boolean) => void;
}

const NO_EMPLOYER = { employer: 0, employerOrders: 0, employerOffers: 0 };

export const useWaitingStore = create<WaitingState>((set, get) => ({
  hub: 0,
  ...NO_EMPLOYER,
  userId: null,
  at: 0,
  load: (userId, force) => {
    const s = get();
    if (!userId) {
      if (s.userId || s.hub || s.employer) set({ hub: 0, ...NO_EMPLOYER, userId: null, at: 0 });
      return;
    }
    if (!force && s.userId === userId && Date.now() - s.at < FRESH_MS) return;
    // marked before the answer comes back, so two menus on one page ask once
    set(s.userId === userId ? { at: Date.now() } : { hub: 0, ...NO_EMPLOYER, userId, at: Date.now() });
    void Promise.allSettled([api<HubOverview>("/v1/hub/overview"), api<EmployerOverview>("/v1/employer/overview")]).then(([h, e]) => {
      if (get().userId !== userId) return;
      // a side that could not be read keeps its last number instead of dropping to zero
      set((now) => ({
        hub: h.status === "fulfilled" ? h.value.ordersToDo : now.hub,
        ...(e.status === "fulfilled"
          ? { employer: e.value.ordersToDo + e.value.proposalsNew, employerOrders: e.value.ordersToDo, employerOffers: e.value.proposalsNew }
          : { employer: now.employer }),
      }));
    });
  },
}));

/** reads the numbers again when the page (`path`) or the account changes; mount once per shell */
export function useWaitingRefresh(path: string) {
  const ready = useSession((s) => s.ready);
  const userId = useSession((s) => s.user?.id ?? null);
  const load = useWaitingStore((s) => s.load);
  useEffect(() => {
    if (ready) load(userId);
  }, [ready, userId, path, load]);
}

export const useWaiting = (side: "hub" | "employer") => useWaitingStore((s) => s[side]);

"use client";

/**
 * How many things wait for the signed-in person on each side of Edity, read from the two
 * overview endpoints the workspaces already use (no extra backend work):
 *   Creator Hub : orders where the creator has the next move (send a draft, fix it, post), invites
 *                 to a campaign and brands that wrote through the media kit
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
  /** hubOrders + invites + inquiries */
  hub: number;
  hubOrders: number;
  invites: number;
  inquiries: number;
  /** employerOrders + employerOffers */
  employer: number;
  employerOrders: number;
  employerOffers: number;
  /** the sides whose numbers have been read: until then they are zero because nobody knows */
  known: { hub: boolean; employer: boolean };
  /** the account the numbers belong to, and when they were read */
  userId: string | null;
  at: number;
  load: (userId: string | null, force?: boolean) => void;
}

const NO_HUB = { hub: 0, hubOrders: 0, invites: 0, inquiries: 0 };
const NO_EMPLOYER = { employer: 0, employerOrders: 0, employerOffers: 0 };
const UNKNOWN = { known: { hub: false, employer: false } };

export const useWaitingStore = create<WaitingState>((set, get) => ({
  ...NO_HUB,
  ...NO_EMPLOYER,
  ...UNKNOWN,
  userId: null,
  at: 0,
  load: (userId, force) => {
    const s = get();
    if (!userId) {
      if (s.userId || s.hub || s.employer) set({ ...NO_HUB, ...NO_EMPLOYER, ...UNKNOWN, userId: null, at: 0 });
      return;
    }
    if (!force && s.userId === userId && Date.now() - s.at < FRESH_MS) return;
    // marked before the answer comes back, so two menus on one page ask once
    set(s.userId === userId ? { at: Date.now() } : { ...NO_HUB, ...NO_EMPLOYER, ...UNKNOWN, userId, at: Date.now() });
    void Promise.allSettled([api<HubOverview>("/v1/hub/overview"), api<EmployerOverview>("/v1/employer/overview")]).then(([h, e]) => {
      if (get().userId !== userId) return;
      // a side that could not be read keeps its last number instead of dropping to zero
      set((now) => ({
        ...(h.status === "fulfilled"
          ? { hub: h.value.ordersToDo + h.value.invitesNew + h.value.inquiriesNew, hubOrders: h.value.ordersToDo, invites: h.value.invitesNew, inquiries: h.value.inquiriesNew }
          : { hub: now.hub }),
        ...(e.status === "fulfilled"
          ? { employer: e.value.ordersToDo + e.value.proposalsNew, employerOrders: e.value.ordersToDo, employerOffers: e.value.proposalsNew }
          : { employer: now.employer }),
        known: { hub: now.known.hub || h.status === "fulfilled", employer: now.known.employer || e.status === "fulfilled" },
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

/** `null` until the number has been read */
export const useWaiting = (side: "hub" | "employer") => useWaitingStore((s) => (s.known[side] ? s[side] : null));

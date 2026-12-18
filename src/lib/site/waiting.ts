"use client";

/**
 * How many things wait for the signed-in person on each side of Edity (GET /v1/me/waiting):
 *   Creator Hub : orders where the creator has the next move (send a draft, fix it, post), invites
 *                 to a campaign and brands that wrote through the media kit
 *   employer    : orders where the employer has the next move (pay, check a draft, confirm a
 *                 post) plus offers on their open job posts that have no answer yet
 *   notices     : what the Edity team did to something they posted, until they have read it
 *
 * Asked for when a page opens, never on a timer, and at most once a minute per account.
 */
import { useEffect } from "react";
import { create } from "zustand";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { WaitingCounts } from "@/lib/api/types";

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
  notices: number;
  /** the numbers have been read: until then they are zero because nobody knows */
  known: boolean;
  /** the account the numbers belong to, and when they were read */
  userId: string | null;
  at: number;
  load: (userId: string | null, force?: boolean) => void;
}

const NOTHING = { hub: 0, hubOrders: 0, invites: 0, inquiries: 0, employer: 0, employerOrders: 0, employerOffers: 0, notices: 0, known: false };

export const useWaitingStore = create<WaitingState>((set, get) => ({
  ...NOTHING,
  userId: null,
  at: 0,
  load: (userId, force) => {
    const s = get();
    if (!userId) {
      if (s.userId) set({ ...NOTHING, userId: null, at: 0 });
      return;
    }
    if (!force && s.userId === userId && Date.now() - s.at < FRESH_MS) return;
    // marked before the answer comes back, so two menus on one page ask once
    set(s.userId === userId ? { at: Date.now() } : { ...NOTHING, userId, at: Date.now() });
    api<WaitingCounts>("/v1/me/waiting").then(
      (w) => {
        if (get().userId !== userId) return;
        set({
          hub: w.hub + w.invites + w.inquiries,
          hubOrders: w.hub,
          invites: w.invites,
          inquiries: w.inquiries,
          employer: w.employer,
          employerOrders: w.employerOrders,
          employerOffers: w.employerOffers,
          notices: w.notices,
          known: true,
        });
      },
      // numbers that could not be read stay as they were instead of dropping to zero
      () => undefined,
    );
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
export const useWaiting = (side: "hub" | "employer") => useWaitingStore((s) => (s.known ? s[side] : null));

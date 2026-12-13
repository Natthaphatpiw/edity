"use client";

import { create } from "zustand";
import type { PaymentKind } from "@/lib/api/types";

export interface CheckoutTarget {
  /** what to buy; "credits" without an itemId lets the buyer pick a pack (or Pro) first */
  kind: PaymentKind;
  itemId?: string;
  heading?: string;
  sub?: string;
  /** runs once, when the money is confirmed (not when a slip is waiting for a check) */
  onSuccess?: () => void;
}

interface CheckoutStore {
  target: CheckoutTarget | null;
  openCheckout: (target: CheckoutTarget) => void;
  closeCheckout: () => void;
}

/** the payment window (components/billing/CheckoutModal), opened over whatever page is open */
export const useCheckout = create<CheckoutStore>((set) => ({
  target: null,
  openCheckout: (target) => set({ target }),
  closeCheckout: () => set({ target: null }),
}));

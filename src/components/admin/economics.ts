import type { PricingRates } from "@/lib/api/types";

/**
 * The credit maths of edity_backend/src/lib/pricing.ts, for showing what a price change would do
 * before anyone makes it. The server never reads anything from here.
 */
export type Tier = "pro" | "balanced";

/** credits taken per 1 USD of AI cost; `member` = an active Pro-plan account (discount on Pro mode only) */
export const creditRate = (p: PricingRates, tier: Tier, member = false) =>
  p.creditsPerUsd * p.tierMultipliers[tier] * (tier === "pro" && member ? 1 - p.proDiscountPct / 100 : 1);

/** whole credits shown for a job that costs us `usd` */
export const creditsFor = (p: PricingRates, usd: number, tier: Tier, member = false) => Math.max(1, Math.round(usd * creditRate(p, tier, member)));

/** AI cost behind one credit, baht */
export const creditCostThb = (p: PricingRates, usdThb: number, tier: Tier = "balanced", member = false) => usdThb / creditRate(p, tier, member);

/** what is left of a price after the AI cost of its credits, 0.43 = 43% (before payment fees and VAT) */
export const margin = (priceThb: number, credits: number, costPerCredit: number) => (priceThb > 0 ? 1 - (credits * costPerCredit) / priceThb : 0);

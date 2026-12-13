/** Edity's own formula for a first price, and an AI draft of the introduction when asked (POST /v1/ai-tools/bio-coach). */
import { api } from "@/lib/api/client";
import { FEES, type User } from "@/lib/api/types";

export interface Rates {
  organic: number;
  ugc: number;
  sparkAds30d: number;
  threeHooksBundle: number;
}
export interface Coach {
  rateCard: Rates;
  tagline: string;
  bio: string;
}
/** said wherever these prices are shown */
export const RATES_NOTE = "สูตรประเมินของ Edity ไม่ใช่ราคากลางของตลาด ใช้เป็นจุดเริ่มแล้วปรับตามงานจริง";

/** useAi: writes with the AI and takes credits; without it only the formula runs, free */
export const askCoach = (body: { niche: string; followers: number; avgViews: number; style?: string; useAi: boolean }) => api<Coach>("/v1/ai-tools/bio-coach", { body });

/** what Edity keeps from a creator's work; the plan at the moment of the order decides */
export const myFeePct = (user: Pick<User, "plan"> | null | undefined) => (user?.plan === "pro" ? FEES.creatorProPct : FEES.creatorPct);

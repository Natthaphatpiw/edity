"use client";

/** The option lists behind the employer pages' dropdowns. */
import { DEAL_TYPES, EMPLOYER_KINDS, MARKET_CATEGORIES, PLATFORMS, type DealType, type EmployerKind, type MarketCategory, type Platform } from "@/lib/api/types";

export const CATEGORY_OPTIONS = Object.entries(MARKET_CATEGORIES) as [MarketCategory, string][];
/** what a product can be: the last two describe how a creator works, not what is sold */
export const PRODUCT_OPTIONS = CATEGORY_OPTIONS.filter(([k]) => k !== "ugc" && k !== "live");
export const PLATFORM_OPTIONS = Object.entries(PLATFORMS) as [Platform, string][];
export const DEAL_OPTIONS = Object.entries(DEAL_TYPES) as [DealType, string][];
export const KIND_OPTIONS = Object.entries(EMPLOYER_KINDS) as [EmployerKind, string][];

/** follower floors an employer can ask for; the value travels as a string so it fits a select */
export const FOLLOWER_STEPS = [
  ["1000", "1 พันขึ้นไป"],
  ["10000", "1 หมื่นขึ้นไป"],
  ["50000", "5 หมื่นขึ้นไป"],
  ["100000", "1 แสนขึ้นไป"],
] as const;

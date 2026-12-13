"use client";

/** Small pieces the employer pages share: a labelled dropdown and the option lists behind it. */
import { DEAL_TYPES, EMPLOYER_KINDS, MARKET_CATEGORIES, PLATFORMS, type DealType, type EmployerKind, type MarketCategory, type Platform } from "@/lib/api/types";
import { cn } from "@/lib/util/format";

const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5 8l5 5 5-5' fill='none' stroke='%2316191d' stroke-width='1.8' stroke-linecap='round'/%3E%3C/svg%3E\")";

/** a native select in the house look; `label` names it when there is no visible label around it */
export function Dropdown<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
  label?: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value as T)}
      className={cn(
        "h-11 w-full min-w-0 appearance-none truncate rounded-[12px] border border-line bg-white bg-[length:14px] bg-[right_12px_center] bg-no-repeat pl-3.5 pr-9 text-[15px] text-ink outline-none transition-colors focus:border-sky-deep",
        className,
      )}
      style={{ backgroundImage: CHEVRON }}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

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

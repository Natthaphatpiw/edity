import type { MarketCategory } from "@/lib/api/types";
import { MARKET_CATEGORIES } from "@/lib/api/types";
import { cn } from "@/lib/util/format";

/** one soft colour per niche, from the same family as the circles behind a name (see Cover) */
const TINTS = ["#dbe9f9", "#e6e1f6", "#f7e9d3", "#dff0e4", "#f7e0e7"];

/**
 * Cover for a sample (seeded) service or portfolio piece. Sample creators are not real
 * people, so they get their niche written on a plain colour instead of someone's face.
 */
export function SampleCover({ category, line, size = 15, className }: { category: MarketCategory; line?: string; size?: number; className?: string }) {
  const i = [...category].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return (
    <div className={cn("grid h-full w-full place-items-center px-5 text-center", className)} style={{ background: TINTS[i % TINTS.length], fontSize: size }}>
      <div className="min-w-0 max-w-full">
        <span className="block break-words text-[1.15em] font-medium">{MARKET_CATEGORIES[category]}</span>
        {line && <span className="mt-1 line-clamp-3 text-[0.8em] text-n-700">{line}</span>}
      </div>
    </div>
  );
}

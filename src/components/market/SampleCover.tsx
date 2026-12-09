import type { MarketCategory } from "@/lib/api/types";
import { MARKET_CATEGORIES } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Note, type NoteTone } from "@/components/ui/Note";

const TONES: NoteTone[] = ["sky", "lime", "white"];

/**
 * Cover for a sample (seeded) service or portfolio piece. Sample creators are not real
 * people, so they get a note on the desk naming their niche instead of someone's face.
 */
export function SampleCover({ category, line, size = 15, className }: { category: MarketCategory; line?: string; size?: number; className?: string }) {
  const i = [...category].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return (
    <div className={cn("grid h-full w-full place-items-center bg-n-50 px-6", className)}>
      <Note tone={TONES[i % TONES.length]} tilt={i % 2 ? 1.4 : -1.6} className="max-w-[80%] text-center" style={{ fontSize: size }}>
        <span className="block text-[1.15em]">{MARKET_CATEGORIES[category]}</span>
        {line && <span className="mt-1 block text-[0.8em] text-ink-2">{line}</span>}
      </Note>
    </div>
  );
}

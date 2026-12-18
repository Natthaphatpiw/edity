"use client";

import { useState } from "react";
import { cn } from "@/lib/util/format";

/**
 * How often a number has gone up since it was first known. Use it as a `key` to play a movement once
 * per rise. `null` is "not known yet": the first number never counts as a rise.
 */
export function useRise(n: number | null) {
  const [seen, setSeen] = useState({ n, rises: 0 });
  if (n !== seen.n) setSeen({ n: n ?? seen.n, rises: seen.rises + (n !== null && seen.n !== null && n > seen.n ? 1 : 0) });
  return seen.rises;
}

/** the small red number of things that wait, "9+" at most. Nothing at zero; it bumps when it goes up. `spoken` is what a screen reader hears instead */
export function Count({ n, spoken, className }: { n: number | null; spoken?: string; className?: string }) {
  const rises = useRise(n);
  if (!n || n <= 0) return null;
  return (
    <span key={rises} className={cn("tnum inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-alert px-1.5 text-xs font-medium leading-none text-white", rises > 0 && "bump", className)}>
      <span aria-hidden={!!spoken}>{n > 9 ? "9+" : n}</span>
      {spoken && <span className="sr-only"> {spoken}</span>}
    </span>
  );
}

import { Children, type ReactNode } from "react";
import { cn } from "@/lib/util/format";

/**
 * Short facts about one thing, side by side and parted by hairlines (see `.facts` in globals.css).
 * Empty items are skipped, so a missing fact leaves no gap.
 */
export function Facts({ children, className, as: As = "p" }: { children: ReactNode; className?: string; as?: "p" | "div" | "span" }) {
  return (
    <As className={cn("facts", className)}>
      {Children.toArray(children).map((c, i) => (
        <span key={i}>{c}</span>
      ))}
    </As>
  );
}

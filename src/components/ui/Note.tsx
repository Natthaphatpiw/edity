import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/util/format";

export type NoteTone = "sky" | "lime" | "white";

/**
 * A tinted slip of text: a style trait, a remembered habit, a line of the brief, the next step of
 * an order. Plain words on a tint; never a frame for a whole section.
 */
export function Note({
  tone = "sky",
  stick,
  delay = 0,
  className,
  style,
  children,
  as: As = "div",
}: {
  tone?: NoteTone;
  /** play the entrance, one slip after another with `delay` */
  stick?: boolean;
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  as?: "div" | "li";
}) {
  return (
    <As data-tone={tone} className={cn("note px-4 py-3 text-base", stick && "note-stick", className)} style={{ "--d": `${delay}ms`, ...style } as CSSProperties}>
      {children}
    </As>
  );
}

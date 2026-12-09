import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/util/format";

export type NoteTone = "sky" | "lime" | "white";

/**
 * A sticky note. Used only where a note means something: a style trait, a remembered
 * habit, a brief line, the next step of an order.
 */
export function Note({
  tone = "sky",
  tilt = 0,
  tape = true,
  stick,
  delay = 0,
  className,
  style,
  children,
  as: As = "div",
}: {
  tone?: NoteTone;
  /** degrees; keep within ±2.5 */
  tilt?: number;
  tape?: boolean;
  /** play the peel-and-stick entrance */
  stick?: boolean;
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  as?: "div" | "li";
}) {
  return (
    <As
      data-tone={tone}
      data-tape={tape ? "" : undefined}
      className={cn("note px-3.5 pb-3 pt-3.5 text-[15px] leading-snug", stick && "note-stick", className)}
      style={
        {
          rotate: stick ? undefined : `${tilt}deg`,
          "--r": `${tilt}deg`,
          "--d": `${delay}ms`,
          "--tape-tilt": `${tilt > 0 ? -4 : 3}deg`,
          ...style,
        } as CSSProperties
      }
    >
      {children}
    </As>
  );
}

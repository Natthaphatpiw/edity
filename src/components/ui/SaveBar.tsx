import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";

/**
 * The save row of a long form. It floats at the bottom of the screen only while `stick` (there is
 * something to save), and never on a screen too short to give a row away (a phone held sideways).
 */
export function SaveBar({ children, stick = true, className }: { children: ReactNode; stick?: boolean; className?: string }) {
  return (
    <div
      data-savebar={stick || undefined}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2",
        stick && "sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 rounded-3xl border-[1.5px] border-white bg-white/95 p-3 shadow-lift sm:rounded-full sm:pl-5 short:static",
        className,
      )}
    >
      {children}
    </div>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";

/**
 * The save row of a long form. It stays at the bottom of the screen only while `stick` (there is
 * something to save), and never on a screen too short to give a row away (a phone held sideways).
 */
export function SaveBar({ children, stick = true, className }: { children: ReactNode; stick?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "-mx-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0",
        stick && "sticky bottom-0 z-10 short:static",
        className,
      )}
    >
      {children}
    </div>
  );
}

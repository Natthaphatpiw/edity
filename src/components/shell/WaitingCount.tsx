"use client";

import { cn } from "@/lib/util/format";
import { useWaiting } from "@/lib/site/waiting";

/**
 * The small number on a Creator Hub or employer entry: how many things there wait for this
 * person. Nothing is drawn at zero. Screen readers hear it as part of the link's name.
 */
export function WaitingCount({ side, className, invert }: { side: "hub" | "employer"; className?: string; invert?: boolean }) {
  const n = useWaiting(side);
  if (n <= 0) return null;
  return (
    <span
      className={cn(
        "tnum inline-grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-[5px] text-[11px] font-semibold leading-none",
        invert ? "bg-white text-ink" : "bg-ink text-white",
        className,
      )}
    >
      <span aria-hidden>{n > 9 ? "9+" : n}</span>
      <span className="sr-only"> มี {n} เรื่องรอคุณ</span>
    </span>
  );
}

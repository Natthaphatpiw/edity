"use client";

import { cn } from "@/lib/util/format";
import { useWaiting } from "@/lib/site/waiting";

/**
 * The small number on a Creator Hub or employer entry: how many things there wait for this
 * person. Nothing is drawn at zero. Screen readers hear it as part of the link's name.
 */
export function WaitingCount({ side, className }: { side: "hub" | "employer"; className?: string }) {
  const n = useWaiting(side);
  if (n <= 0) return null;
  return (
    <span
      className={cn(
        "tnum inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-alert px-1.5 text-xs font-medium leading-none text-white",
        className,
      )}
    >
      <span aria-hidden>{n > 9 ? "9+" : n}</span>
      <span className="sr-only"> มี {n} เรื่องรอคุณ</span>
    </span>
  );
}

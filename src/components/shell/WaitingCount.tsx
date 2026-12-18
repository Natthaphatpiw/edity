"use client";

import { Count } from "@/components/ui/Count";
import { useWaiting } from "@/lib/site/waiting";

/**
 * The small number on a Creator Hub or employer entry: how many things there wait for this
 * person. Nothing is drawn at zero. Screen readers hear it as part of the link's name.
 */
export function WaitingCount({ side, className }: { side: "hub" | "employer"; className?: string }) {
  const n = useWaiting(side);
  return <Count n={n} spoken={`มี ${n} เรื่องรอคุณ`} className={className} />;
}

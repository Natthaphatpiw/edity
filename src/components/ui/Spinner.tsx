import { Ellipsis, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/util/format";

/** work is going on. With less motion asked for, three dots that stand still */
export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <>
      <LoaderCircle size={size} aria-hidden className={cn("shrink-0 animate-spin motion-reduce:hidden", className)} />
      <Ellipsis size={size} aria-hidden className={cn("shrink-0 motion-safe:hidden", className)} />
    </>
  );
}

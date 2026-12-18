import type { ComponentProps } from "react";
import { cn } from "@/lib/util/format";
import { listCard } from "@/components/market/Cover";

/**
 * What stands in for content while it loads, in the shape the content will have. One block; the lists
 * below are made of it. Give the size in `className`, and a corner when it is not a 20px one.
 */
export function Skeleton({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("animate-pulse bg-ink/5", !className?.includes("rounded") && "rounded-2xl", className)} {...rest} />;
}

/** plain rows, inside a card or on the ground */
export function ListSkeleton({ rows, className }: { rows: number; className?: string }) {
  return (
    <ul className={cn("mt-4 space-y-2", className)} aria-busy="true" aria-label="กำลังโหลด">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i}>
          <Skeleton className="h-16" />
        </li>
      ))}
    </ul>
  );
}

/** the same footprint as a list of people while it loads, on a card of its own */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul className={listCard} aria-busy="true" aria-label="กำลังโหลดรายการ">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex gap-4 py-4">
          <Skeleton className="size-13 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2.5 pt-1">
            <Skeleton className="h-4 w-3/5 rounded-full" />
            <Skeleton className="h-3 w-2/5 rounded-full" />
            <Skeleton className="h-3 w-1/3 rounded-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** and of a wall of tiles */
export function TilesSkeleton({ tiles = 6, className }: { tiles?: number; className?: string }) {
  return (
    <ul className={className} aria-busy="true" aria-label="กำลังโหลดรายการ">
      {Array.from({ length: tiles }, (_, i) => (
        <li key={i} className="card h-[18.5rem]">
          <div className="flex items-center gap-3">
            <Skeleton className="size-14 rounded-full" />
            <Skeleton className="h-4 w-2/5 rounded-full" />
          </div>
          <Skeleton className="mt-5 h-4 rounded-full" />
          <Skeleton className="mt-2 h-4 w-3/5 rounded-full" />
          <Skeleton className="mt-8 h-6 rounded-full" />
          <Skeleton className="mt-8 h-12 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

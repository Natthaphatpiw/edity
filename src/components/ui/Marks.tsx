import { cn } from "@/lib/util/format";

/**
 * State is a mark, not a colour chip: tick = done, strike = blocked/cancelled,
 * folded flag = where things stand now, ring = waiting.
 */
export type MarkKind = "tick" | "now" | "wait" | "strike";

export function Mark({ kind, className }: { kind: MarkKind; className?: string }) {
  if (kind === "tick")
    return (
      <svg viewBox="0 0 20 20" className={cn("h-5 w-5 shrink-0", className)} aria-hidden>
        <path d="M4 10.5l3.6 3.6L16 5.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (kind === "strike")
    return (
      <svg viewBox="0 0 20 20" className={cn("h-5 w-5 shrink-0", className)} aria-hidden>
        <path d="M4 10h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  if (kind === "now")
    return (
      <svg viewBox="0 0 20 20" className={cn("h-5 w-5 shrink-0", className)} aria-hidden>
        <path d="M5 3v14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M5 4h10l-2.6 3.4L15 11H5z" fill="var(--lime)" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 20 20" className={cn("h-5 w-5 shrink-0", className)} aria-hidden>
      <circle cx="10" cy="10" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="2.4 2.2" />
    </svg>
  );
}

/** "ตัวอย่าง" stamp for seeded or illustrative data */
export function SampleTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-[4px] border border-dashed border-n-400 px-1.5 text-[11px] font-medium leading-none text-n-600",
        className,
      )}
    >
      ตัวอย่าง
    </span>
  );
}

/** a plain list bullet: "includes" and "to deliver" lists are not done yet, so they never get a tick */
export function Dash({ className }: { className?: string }) {
  return <span aria-hidden className={cn("mt-[0.72em] block h-[1.5px] w-2.5 shrink-0 rounded-full bg-ink/40", className)} />;
}

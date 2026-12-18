import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/util/format";
import { Spinner } from "./Spinner";

type Variant = "ink" | "line" | "quiet" | "sky" | "danger" | "delete";
type Size = "sm" | "md" | "lg";

/** the answer to a press, for everything that stands alone: it gives way a little. Rows of a list darken instead */
export const press = "transition-[background-color,border-color,color,box-shadow,opacity,scale] duration-150 motion-safe:active:scale-[0.97]";

const base = `relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold ${press} disabled:pointer-events-none aria-disabled:pointer-events-none`;
/**
 * ink    the one main action of a page
 * line   second-rank: a white pill on the ground, a grey fill inside a card (the card decides)
 * quiet  an action in passing, no shape until pointed at
 * sky    an offer from น้อง Edity
 * danger takes something away; `delete` is the final step of that
 */
const variants: Record<Variant, string> = {
  ink: "bg-ink text-white hover:bg-n-800 disabled:bg-n-200 disabled:text-n-500 aria-disabled:not-data-working:bg-n-200 aria-disabled:not-data-working:text-n-500",
  line: "bg-raise font-medium text-ink shadow-raise hover:bg-raise-hover disabled:opacity-45 aria-disabled:not-data-working:opacity-45",
  quiet: "font-medium text-n-700 hover:bg-ink/5 hover:text-ink disabled:opacity-45",
  sky: "bg-note-sky text-sky-ink hover:bg-[#cfe3f8] disabled:opacity-45",
  danger: "bg-bad-tint font-medium text-bad hover:bg-[#fbdde3] disabled:opacity-45",
  delete: "bg-alert text-white hover:bg-bad disabled:opacity-45",
};
const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-sm pointer-coarse:h-11",
  md: "h-12 px-5.5 text-base",
  lg: "h-13.5 px-7 text-base",
};

export function buttonClass(variant: Variant = "ink", size: Size = "md", extra?: string) {
  return cn(base, variants[variant], sizes[size], extra);
}

/** what the spinner and the tick are drawn in, while the label under them is clear */
const mark: Record<Variant, string> = { ink: "text-white", line: "text-ink", quiet: "text-ink", sky: "text-sky-ink", danger: "text-bad", delete: "text-white" };

/**
 * `busy`: a spinner over the label, so the button keeps its width; it cannot be pressed again and keeps
 * the keyboard focus. `done`: a tick in the same place. Both come from `useSubmit`.
 */
export function Button({
  variant = "ink",
  size = "md",
  className,
  busy,
  done,
  children,
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; busy?: boolean; done?: boolean }) {
  const working = busy || done;
  return (
    <button
      type="button"
      {...rest}
      // not `disabled`: that would drop the keyboard focus while it works
      {...(working && { disabled: false, "aria-disabled": true, "aria-busy": busy || undefined, "data-working": "", onClick: (e) => e.preventDefault() })}
      className={buttonClass(variant, size, cn(working && "!text-transparent [&>:not([data-mark])]:opacity-0", className))}
    >
      {children}
      {working && (
        <span data-mark aria-hidden className={cn("absolute inset-0 grid place-items-center", mark[variant])}>
          {busy ? <Spinner size={size === "sm" ? 17 : 20} /> : <Check size={size === "sm" ? 18 : 21} strokeWidth={2.4} className="pop-in" />}
        </span>
      )}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "ink",
  size = "md",
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/util/format";

type Variant = "ink" | "line" | "quiet" | "sky" | "danger" | "delete";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[background-color,color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:pointer-events-none aria-disabled:pointer-events-none";
/**
 * ink    the one main action of a page
 * line   second-rank: a white pill on the ground, a grey fill inside a card (the card decides)
 * quiet  an action in passing, no shape until pointed at
 * sky    an offer from น้อง Edity
 * danger takes something away; `delete` is the final step of that
 */
const variants: Record<Variant, string> = {
  ink: "bg-ink text-white hover:bg-n-800 disabled:bg-n-200 disabled:text-n-500 aria-disabled:bg-n-200 aria-disabled:text-n-500",
  line: "bg-raise font-medium text-ink shadow-raise hover:bg-raise-hover disabled:opacity-45 aria-disabled:opacity-45",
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

export function Button({
  variant = "ink",
  size = "md",
  className,
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...rest} />;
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

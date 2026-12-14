import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/util/format";

type Variant = "ink" | "line" | "quiet" | "sky" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";
const variants: Record<Variant, string> = {
  ink: "bg-ink text-white hover:bg-n-700",
  line: "border border-line bg-white text-ink hover:border-n-400",
  quiet: "text-ink-2 hover:bg-n-100 hover:text-ink",
  sky: "bg-sky-tint text-sky-ink hover:bg-note-sky",
  danger: "border border-bad/30 bg-white text-bad hover:bg-bad-tint",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm pointer-coarse:h-11",
  md: "h-11 px-5 text-base",
  lg: "h-13 px-7 text-base",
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

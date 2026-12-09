import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";

/**
 * A clip standing on the desk at real proportions. `ratio` follows the footage
 * (9:16 by default); the frame is a hairline, not a device bezel.
 */
export function Phone({
  ratio = "9/16",
  className,
  children,
  label,
  dim,
}: {
  ratio?: string;
  className?: string;
  children?: ReactNode;
  label?: ReactNode;
  dim?: boolean;
}) {
  return (
    <figure className={cn("flex flex-col gap-2", className)}>
      <div
        className={cn(
          "relative overflow-hidden rounded-[18px] bg-n-900 shadow-object ring-1 ring-ink/80",
          dim && "opacity-90",
        )}
        style={{ aspectRatio: ratio }}
      >
        {children}
      </div>
      {label ? <figcaption className="px-0.5 text-[13px] leading-tight text-ink-2">{label}</figcaption> : null}
    </figure>
  );
}

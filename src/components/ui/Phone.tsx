import type { ReactNode } from "react";
import { cn } from "@/lib/util/format";

/**
 * A clip at its real proportions. `ratio` follows the footage (9:16 by default).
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
          "relative overflow-hidden rounded-2xl bg-n-900 shadow-object",
          dim && "opacity-90",
        )}
        style={{ aspectRatio: ratio }}
      >
        {children}
      </div>
      {label ? <figcaption className="px-0.5 text-sm leading-tight text-ink-2">{label}</figcaption> : null}
    </figure>
  );
}

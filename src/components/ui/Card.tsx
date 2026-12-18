import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/util/format";
import { Duo, type DuoName } from "./Duo";

/** A white card on the ground. `tone="sky"` for money and the one offer of a page. Cards are never nested. */
export function Card({ as: As = "section", tone, className, children, ...rest }: Omit<ComponentProps<"section">, "ref"> & { as?: "section" | "div" | "article" | "aside" | "li" | "form"; tone?: "sky" }) {
  const C = As as "section";
  return (
    <C className={cn(tone === "sky" ? "card-sky" : "card", className)} {...rest}>
      {children}
    </C>
  );
}

/** the first line of a card (or of a block on the ground): what it is, and one link or control at the right */
export function CardHead({ title, sub, action, id, as: As = "h2", className }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; id?: string; as?: "h2" | "h3"; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        <As id={id} className="text-xl font-semibold">
          {title}
        </As>
        {sub && <p className="mt-0.5 text-sm text-ink-2">{sub}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/** "ดูทั้งหมด" at the right of a card's first line */
export function MoreLink({ href, children = "ดูทั้งหมด" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-end rounded-full text-sm text-sky-deep hover:text-ink hover:underline">
      {children}
    </Link>
  );
}

/**
 * One line of a list inside a card: icon tile or picture, name, one line of help, a value or
 * control at the right. With `href` or `onClick` the whole row is the target.
 * Put rows in a `<div className="divide-y divide-line-2">`.
 */
export function Row({
  icon,
  media,
  title,
  sub,
  right,
  href,
  onClick,
  chevron = !!(href || onClick),
  className,
}: {
  icon?: DuoName;
  /** a picture or avatar in place of the icon tile */
  media?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {media ?? (icon && <IconTile name={icon} />)}
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">{title}</span>
        {sub && <span className="mt-0.5 block text-sm text-ink-2">{sub}</span>}
      </span>
      {right && <span className="flex shrink-0 items-center gap-2 text-right">{right}</span>}
      {chevron && <ChevronRight size={18} className="shrink-0 text-n-400" aria-hidden />}
    </>
  );
  const cls = cn("flex min-h-14 items-center gap-3.5 py-3 text-left", className);
  // the wash of a hovered row reaches 8px past the text on both sides; the wrapper keeps the list's hairline straight
  const hot = "-mx-2 w-[calc(100%+1rem)] rounded-2xl px-2 transition-colors hover:bg-n-100 active:bg-n-200";
  if (href)
    return (
      <div>
        <Link href={href} className={cn(cls, hot)}>
          {body}
        </Link>
      </div>
    );
  if (onClick)
    return (
      <div>
        <button type="button" onClick={onClick} className={cn(cls, hot)}>
          {body}
        </button>
      </div>
    );
  return <div className={cn(cls, "w-full")}>{body}</div>;
}

/** a two-tone icon on its quiet square */
export function IconTile({ name, size = 44, className }: { name: DuoName; size?: number; className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-xl bg-n-100", className)} style={{ width: size, height: size }}>
      <Duo name={name} size={Math.round(size * 0.52)} />
    </span>
  );
}

/** a small pill that names a state or a kind. `alert` only when the reader must act now */
export function Tag({ tone = "plain", children, className }: { tone?: "plain" | "sky" | "good" | "bad" | "warn" | "ink" | "alert"; children: ReactNode; className?: string }) {
  const tones = {
    plain: "bg-n-100 text-n-700",
    sky: "bg-note-sky text-sky-ink",
    good: "bg-good-tint text-good",
    bad: "bg-bad-tint text-bad",
    warn: "bg-warn-tint text-warn",
    ink: "bg-ink text-white",
    alert: "bg-alert text-white",
  } as const;
  return <span className={cn("inline-flex min-h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

/** name on the left, value on the right: prices, settings read back, a summary */
export function Pair({ name, children, strong }: { name: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-2 text-sm", strong && "text-base")}>
      <dt className={strong ? "font-medium text-ink" : "text-ink-2"}>{name}</dt>
      <dd className={cn("tnum text-right text-ink", strong ? "font-semibold" : "font-medium")}>{children}</dd>
    </div>
  );
}

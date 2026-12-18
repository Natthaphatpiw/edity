"use client";

import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/util/format";
import { press } from "./Button";

/**
 * The three ways to choose one thing:
 *   Tabs       where you are: white pills on the ground, the current one ink (links)
 *   Segmented  two to four ways of doing the same thing: one capsule, the picked part white
 *   chipClass  a filter or an option among many: a pill, the picked one ink
 *   Options    a choice that needs a line of explanation: cards with a tick
 */
export const chipClass = (on: boolean, extra?: string) =>
  cn(
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm disabled:opacity-40",
    press,
    on ? "bg-ink font-medium text-white" : "bg-raise text-n-700 shadow-raise hover:bg-raise-hover hover:text-ink",
    extra,
  );

/** a row of white pills; scrolls sideways on a phone and keeps the current one in view */
export function Tabs({ items, current, label, className, after }: { items: { href: string; label: ReactNode; extra?: ReactNode }[]; current: string; label: string; className?: string; after?: ReactNode }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = row.current;
    const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2 });
  }, [current]);
  return (
    <nav ref={row} aria-label={label} className={cn("no-scrollbar relative -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1.5 sm:-mx-6 sm:px-6", className)}>
      {items.map((n) => (
        <Link key={n.href} href={n.href} aria-current={n.href === current ? "page" : undefined} className={chipClass(n.href === current, "shrink-0 text-[0.9375rem]")}>
          {n.label}
          {n.extra}
        </Link>
      ))}
      {after}
    </nav>
  );
}

const step = (e: KeyboardEvent, n: number, at: number, go: (i: number) => void) => {
  const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  if (!d) return;
  e.preventDefault();
  const next = (at + d + n) % n;
  go(next);
  (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
};

export function Segmented<T extends string>({ options, value, onChange, label, className, size = "md" }: { options: readonly (readonly [T, ReactNode])[]; value: T; onChange: (v: T) => void; label: string; className?: string; size?: "sm" | "md" }) {
  const at = options.findIndex(([k]) => k === value);
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex max-w-full rounded-full bg-white/70 p-1 [.card_&]:bg-n-100 [.pop_&]:bg-n-100", className)}>
      {options.map(([k, text], i) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={k === value}
          tabIndex={i === Math.max(0, at) ? 0 : -1}
          onClick={() => onChange(k)}
          onKeyDown={(e) => step(e, options.length, i, (j) => onChange(options[j][0]))}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full",
            press,
            size === "sm" ? "min-h-9 px-3.5 text-sm pointer-coarse:min-h-11" : "min-h-11 px-5 text-base",
            k === value ? "bg-white font-medium text-ink shadow-knob" : "text-n-700 hover:text-ink",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** option cards: a name, a line of help and what it costs; the picked one carries an ink edge and a tick */
export function Options<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly { key: T; title: ReactNode; text?: ReactNode; foot?: ReactNode; disabled?: boolean }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const at = options.findIndex((o) => o.key === value);
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2", className)}>
      {options.map((o, i) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            tabIndex={i === Math.max(0, at) ? 0 : -1}
            onClick={() => onChange(o.key)}
            onKeyDown={(e) => step(e, options.length, i, (j) => onChange(options[j].key))}
            className={cn(
              "relative flex min-h-11 flex-col items-start rounded-2xl border-[1.5px] bg-white p-4 pr-12 text-left transition-[background-color,border-color,box-shadow] active:bg-n-50 disabled:opacity-50",
              on ? "border-ink" : "border-line shadow-note hover:border-n-300",
            )}
          >
            <span className="block font-medium">{o.title}</span>
            {o.text && <span className="mt-0.5 block text-sm text-ink-2">{o.text}</span>}
            {o.foot && <span className="mt-1.5 block text-sm font-medium text-sky-deep">{o.foot}</span>}
            {on && (
              <span aria-hidden className="absolute right-4 top-4 grid size-5.5 place-items-center rounded-full bg-ink text-white">
                <Check size={13} strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

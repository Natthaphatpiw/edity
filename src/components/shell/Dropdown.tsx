"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/util/format";

/**
 * A button and the small card that opens under it: the header's menus, and with `inline` a menu
 * inside a page. Escape, a press outside, or going to another page closes it; focus returns to
 * the button.
 */
export function Dropdown({
  label,
  button,
  buttonClassName,
  className,
  inline,
  children,
}: {
  /** accessible name of both the button and the card */
  label: string;
  button: ReactNode;
  buttonClassName?: string;
  className?: string;
  /** opens beside its own button on every width, instead of across the header on a phone */
  inline?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const path = usePathname();
  // the address it was opened on: moving to another page closes it without an effect
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback(() => setOpenAt(null), []);

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", key);
    };
  }, [open, close]);

  return (
    <div
      ref={box}
      // on a phone the card takes the width of the header, whichever button opened it
      className={inline ? "relative" : "sm:relative"}
      onBlur={(e) => {
        if (open && e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) close();
      }}
    >
      <button ref={trigger} type="button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpenAt(open ? null : path)} className={buttonClassName}>
        {button}
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={label}
          className={cn(
            "pop pop-in absolute z-50 overflow-y-auto p-3",
            inline ? "right-0 top-[calc(100%+0.25rem)] w-72 max-w-[calc(100vw-3rem)]" : "inset-x-0 top-[calc(100%+0.75rem)] max-h-[calc(100dvh-7rem)] sm:left-auto sm:w-85",
            className,
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

/** one line of a header menu */
export const menuRow = "flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-base transition-colors hover:bg-n-100 active:bg-n-200 aria-[current=page]:bg-n-100 aria-[current=page]:font-medium";

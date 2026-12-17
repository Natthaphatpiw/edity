"use client";

import { useEffect, useRef, type RefObject } from "react";

const STOPS = "a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),video[controls],[tabindex]:not([tabindex='-1'])";

/**
 * For a window that is not the browser's own <dialog>: while it is open the keyboard starts inside it
 * and Tab stays there, and once it closes focus goes back to what opened it.
 */
export function useFocusInside(box: RefObject<HTMLElement | null>, open: boolean) {
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    from.current = document.activeElement as HTMLElement | null;
    const stops = () => [...el.querySelectorAll<HTMLElement>(STOPS)].filter((e) => e.getClientRects().length > 0);
    if (!el.contains(document.activeElement)) stops()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const all = stops();
      const at = all.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? all.at(-1) : undefined) : at < 0 || at === all.length - 1 ? all[0] : undefined;
      if (!next) return;
      e.preventDefault();
      next.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (from.current?.isConnected) from.current.focus({ preventScroll: true });
    };
  }, [box, open]);
}

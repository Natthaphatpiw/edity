"use client";

import { useEffect, useState, type RefObject } from "react";
import { panels, sheetOpen } from "./zone";

/**
 * True while the library or the inspector is open as a sheet (narrow screens). The editor
 * keeps that in its own state, so it is read from the page: the panels change class when they
 * open, and stop being sheets when the page grows wide.
 */
export function useSheetOpen(inside: RefObject<Element | null>) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const els = panels(inside.current);
    const check = () => setOpen(sheetOpen(els));
    const watch = new MutationObserver(check);
    els.forEach((el) => watch.observe(el, { attributes: true, attributeFilter: ["class", "style", "hidden"] }));
    const first = requestAnimationFrame(check);
    window.addEventListener("resize", check);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(first);
      window.removeEventListener("resize", check);
    };
  }, [inside]);
  return open;
}

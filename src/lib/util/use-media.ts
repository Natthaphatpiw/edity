"use client";

import { useCallback, useSyncExternalStore } from "react";

/** whether a media query holds now; `first` is the answer before the browser has been asked */
export function useMedia(query: string, first = true) {
  const subscribe = useCallback(
    (say: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", say);
      return () => m.removeEventListener("change", say);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => first,
  );
}

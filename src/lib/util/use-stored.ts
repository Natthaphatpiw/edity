"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** what the browser would not keep (storage turned off): it holds until the page is closed */
const here = new Map<string, string>();
const read = (key: string) => {
  try {
    return here.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
};
const subscribe = (on: () => void) => {
  listeners.add(on);
  window.addEventListener("storage", on);
  return () => {
    listeners.delete(on);
    window.removeEventListener("storage", on);
  };
};

/** like useState, kept in localStorage; a render with no browser (the server's) uses `fallback` */
export function useStored<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const value = raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = (v: T) => {
    try {
      localStorage.setItem(key, v);
      here.delete(key);
    } catch {
      here.set(key, v);
    }
    listeners.forEach((l) => l());
  };
  return [value, set];
}

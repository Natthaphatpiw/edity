"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./client";

type Slot<T> = { key: string | null; data: T | null; error: string | null };

/**
 * Minimal fetch-on-mount hook. `path = null` skips the request.
 * `deps` only trigger a refetch (e.g. the signed-in user changed).
 * The previous data stays on screen while a new request is in flight.
 */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [tick, setTick] = useState(0);
  const key = path ? `${path}#${deps.map((d) => String(d)).join("|")}#${tick}` : null;
  const [slot, setSlot] = useState<Slot<T>>({ key: null, data: null, error: null });

  useEffect(() => {
    if (!path || !key) return;
    let live = true;
    api<T>(path).then(
      (data) => live && setSlot({ key, data, error: null }),
      (e: unknown) => live && setSlot((s) => ({ key, data: s.data, error: (e as Error).message })),
    );
    return () => {
      live = false;
    };
  }, [path, key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((data: T) => setSlot((s) => ({ ...s, data, error: null })), []);

  const settled = slot.key === key;
  return {
    data: slot.data,
    error: settled ? slot.error : null,
    loading: !!key && !settled,
    reload,
    setData,
  };
}

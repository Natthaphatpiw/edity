"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { HandleCheck } from "@/lib/api/types";

/** the server answers "too short" too, but nobody needs to hear that after two letters */
const MIN = 3;

/**
 * Whether a link name can be used, asked while it is typed (400 ms after the last key). `null` while
 * nothing is known, for the person's own name, and when the server could not be asked: saving checks again.
 */
export function useHandleCheck(value: string, own: string | undefined): HandleCheck | null {
  const [answer, setAnswer] = useState<{ value: string; check: HandleCheck } | null>(null);
  const ask = value.length >= MIN && value !== own;
  useEffect(() => {
    if (!ask) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      api<HandleCheck>(`/v1/hub/handle?value=${encodeURIComponent(value)}`, { signal: ac.signal }).then(
        (check) => setAnswer({ value, check }),
        () => undefined,
      );
    }, 400);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [ask, value]);
  return ask && answer?.value === value ? answer.check : null;
}

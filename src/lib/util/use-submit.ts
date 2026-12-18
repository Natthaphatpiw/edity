"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** how long the tick stays on a button */
const TICK_MS = 1000;

/** thrown when the page has already said what is wrong in a place of its own (a plan limit, a field) */
export class Said extends Error {}

/** says which thing failed before the server's reason: `api(…).catch(because("บล็อกไม่สำเร็จ"))` */
export const because = (what: string) => (e: unknown): never => {
  throw new Error(`${what} ${(e as Error).message}`);
};

type Now = { on: "idle" | "busy" | "done"; error: string | null };

/**
 * One press of a button that sends or saves: it works, shows a tick for a second, and keeps what went
 * wrong in words. Spread `button` on the Button. A second press while it works does nothing.
 *
 *   const save = useSubmit();
 *   <Button {...save.button} onClick={() => void save.run(() => api(…))}>บันทึก</Button>
 *   <Problem>{save.error}</Problem>
 *
 * Pass "leave" when success opens another page: the button stays busy until that page is here.
 * `run` answers false when the work failed. `note` is for a SaveNote beside the button.
 */
export function useSubmit() {
  const [now, setNow] = useState<Now>({ on: "idle", error: null });
  const running = useRef(false);
  const tick = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(tick.current), []);

  const run = useCallback(async (work: () => Promise<unknown>, after: "tick" | "leave" = "tick"): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    clearTimeout(tick.current);
    setNow({ on: "busy", error: null });
    try {
      await work();
      if (after === "tick") {
        setNow({ on: "done", error: null });
        tick.current = setTimeout(() => setNow({ on: "idle", error: null }), TICK_MS);
      }
      return true;
    } catch (e) {
      setNow({ on: "idle", error: e instanceof Said ? null : (e as Error).message || "ทำรายการไม่สำเร็จ ลองอีกครั้ง" });
      return false;
    } finally {
      running.current = false;
    }
  }, []);
  const setError = useCallback((error: string | null) => setNow((s) => ({ ...s, error })), []);

  const busy = now.on === "busy";
  const done = now.on === "done";
  const note: "saving" | "saved" | "error" | "idle" = busy ? "saving" : done ? "saved" : now.error ? "error" : "idle";
  return { busy, done, error: now.error, note, setError, run, button: { busy, done } };
}

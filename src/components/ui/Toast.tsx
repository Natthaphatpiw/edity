"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { cn } from "@/lib/util/format";
import { press } from "./Button";

/**
 * One short line at the bottom of the screen, one at a time: something was deleted and can be taken back,
 * or a change the page made by itself was refused. What went wrong in a form is said in the form.
 *
 * Our windows are <dialog>s, which lie over everything and make the page behind them dead; the line is put
 * inside the open window then. That is why this is not the Sonner of the sign-in pages.
 */
const UNDO_MS = 5000;
const SAY_MS = 7000;

/** `clock`: how much of its time is left, kept here because a line that moves to another window is drawn anew */
type Line = { key: number; text: string; bad?: boolean; undo?: boolean; byKeys?: boolean; clock: { left: number } };
const useLine = create<{ line: Line | null }>(() => ({ line: null }));

let count = 0;
const show = (line: Omit<Line, "key" | "clock">) => useLine.setState({ line: { ...line, key: ++count, clock: { left: line.undo ? UNDO_MS : SAY_MS } } });

/** a refusal nobody is looking at a form for */
export const sayProblem = (text: string) => show({ text, bad: true });

type Undoable = {
  /** sends the deletion; it may run while the page is being closed, so its request needs `keepalive` */
  commit: () => Promise<unknown>;
  /** puts the thing back where it was */
  back: () => void;
};
let pending: (Undoable & { owner: object }) | null = null;

/** the time is up, or the page is left: the deletion goes out now */
function settle(owner?: object) {
  if (!pending || (owner && pending.owner !== owner)) return;
  const p = pending;
  pending = null;
  useLine.setState({ line: null });
  p.commit().catch((e: unknown) => {
    p.back();
    sayProblem(`ลบไม่สำเร็จ จึงใส่กลับให้แล้ว (${(e as Error).message})`);
  });
}
function takeBack() {
  const p = pending;
  pending = null;
  useLine.setState({ line: null });
  p?.back();
}

/**
 * Deleting what is easy to bring back. Hide it at once, then call `offer`: the deletion is sent after
 * 5 s, or the moment the page is left, unless "เลิกทำ" is pressed. A second deletion sends the first.
 * `drop` forgets the pending one without sending it, for when another save already covers it.
 * `sendNow` sends it at once, for when the same thing may be about to be written again.
 */
export function useUndo() {
  const [owner] = useState(() => ({}));
  useEffect(() => () => settle(owner), [owner]);
  const offer = useCallback(
    (text: string, job: Undoable) => {
      settle();
      pending = { ...job, owner };
      // pressed with the keyboard: the button to take it back must be the next thing under the hand
      show({ text, undo: true, byKeys: !!document.activeElement?.matches(":focus-visible") });
    },
    [owner],
  );
  const drop = useCallback(() => {
    if (pending?.owner !== owner) return;
    pending = null;
    useLine.setState({ line: null });
  }, [owner]);
  const sendNow = useCallback(() => settle(owner), [owner]);
  return { offer, drop, sendNow };
}

/** where the line is drawn. Once, in the root layout */
export function ToastHost() {
  const line = useLine((s) => s.line);
  const [into, setInto] = useState<Element | null>(null);
  // the window on top now; one may open or close while the line is there
  useLayoutEffect(() => {
    if (!line) return;
    const top = () => setInto([...document.querySelectorAll("dialog:modal")].at(-1) ?? null);
    top();
    const seen = new MutationObserver(top);
    seen.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
    return () => seen.disconnect();
  }, [line]);
  useEffect(() => {
    const now = () => settle();
    window.addEventListener("pagehide", now);
    return () => window.removeEventListener("pagehide", now);
  }, []);
  const shown = line && <Shown key={line.key} line={line} inside={!!into} />;
  return (
    <>
      <div role="status">{!into && shown}</div>
      {into && shown && createPortal(<div role="status">{shown}</div>, into)}
    </>
  );
}

function Shown({ line, inside }: { line: Line; inside: boolean }) {
  const [held, setHeld] = useState(false);
  const { clock } = line;
  const [gone] = useState(() => clock.left - UNDO_MS);
  const button = useRef<HTMLButtonElement>(null);
  // the clock waits while the line is under the pointer or holds the focus
  useEffect(() => {
    if (held) return;
    const from = performance.now();
    const t = setTimeout(() => (line.undo ? settle() : useLine.setState({ line: null })), clock.left);
    return () => {
      clearTimeout(t);
      clock.left = Math.max(0, clock.left - (performance.now() - from));
    };
  }, [held, line.undo, clock]);
  useEffect(() => {
    if (line.byKeys) button.current?.focus({ preventScroll: true });
  }, [line.byKeys]);

  return (
    <div className={cn("pointer-events-none inset-x-3 z-50 flex justify-center", inside ? "absolute bottom-3" : "fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))]")}>
      <div
        data-held={held || undefined}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className={cn("rise pointer-events-auto relative flex max-w-[460px] items-center gap-2 overflow-hidden rounded-2xl text-sm shadow-lift", line.bad ? "border border-bad/25 bg-bad-tint px-4 py-3 text-bad" : "bg-ink py-1.5 pl-5 pr-1.5 text-white")}
      >
        <p className="line-clamp-3 min-w-0 flex-1 break-words">{line.text}</p>
        {line.undo && (
          <>
            <button ref={button} type="button" onClick={takeBack} className={cn("h-11 shrink-0 rounded-xl px-4 font-medium text-white hover:bg-white/10 focus-visible:!outline-white focus-visible:!outline-offset-[-3px]", press)}>
              เลิกทำ
            </button>
            <span aria-hidden className="run-out absolute inset-x-0 bottom-0 h-0.5 bg-white/55" style={{ animationDelay: `${gone}ms` }} />
          </>
        )}
      </div>
    </div>
  );
}

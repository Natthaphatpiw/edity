"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/util/format";
import { Confirm } from "@/components/workspace/Modal";
import { Button } from "./Button";

const HOLD_MS = 900;

/** a screen reader's press comes as a pointer with no size (iPhone) or a mouse that presses with no force (Android) */
const spoken = (e: PointerEvent) => (e.width === 0 && e.height === 0) || (e.pointerType === "mouse" && e.pressure === 0 && /android/i.test(navigator.userAgent));

/**
 * Takes away work that cannot be brought back: it happens once the ring is full, and letting go early
 * changes nothing. Say "กดค้างเพื่อ…" in the label. The keyboard and a screen reader cannot hold, so for
 * them a press opens the dialog in `ask`; leave `ask` out where the button already stands in a dialog that
 * says what is lost. `onConfirm` answers something true once it is done.
 */
export function HoldButton({
  children,
  ask,
  onConfirm,
  busy,
  error,
  disabled,
  icon = <Trash2 size={12} strokeWidth={2.2} aria-hidden />,
  variant = "danger",
  size = "sm",
  className,
}: {
  children: ReactNode;
  ask?: { title: string; text: ReactNode; yes: string };
  onConfirm: () => Promise<unknown>;
  busy?: boolean;
  /** shown in the dialog; after a hold, the page says it itself */
  error?: string | null;
  disabled?: boolean;
  icon?: ReactNode;
  variant?: "danger" | "quiet" | "line";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [holding, setHolding] = useState(false);
  const [asking, setAsking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** the press came from a finger or a mouse */
  const byHand = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const letGo = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  const press = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || busy) return;
    byHand.current = !spoken(e);
    if (!byHand.current) return;
    // a finger is tied to the button it landed on: untie it, so sliding off counts as letting go
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setHolding(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setHolding(false);
      void onConfirm();
    }, HOLD_MS);
  };
  const click = (e: MouseEvent) => {
    // detail 0 is a key or a screen reader; the click that ends a hold is neither
    if (!byHand.current || e.detail === 0) {
      if (ask) setAsking(true);
      else void onConfirm();
    }
    byHand.current = false;
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        busy={busy}
        disabled={disabled}
        onPointerDown={press}
        onPointerUp={letGo}
        onPointerLeave={letGo}
        onPointerCancel={letGo}
        onContextMenu={(e) => e.preventDefault()}
        onClick={click}
        data-holding={holding || undefined}
        className={cn("touch-manipulation [-webkit-touch-callout:none]", className)}
      >
        <span className="relative -ml-1 grid size-6 shrink-0 place-items-center">
          <svg viewBox="0 0 24 24" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.22" />
            <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="2.4" pathLength="100" className="hold-ring" />
          </svg>
          {icon}
        </span>
        {children}
      </Button>
      {ask && asking && (
        <Confirm title={ask.title} yes={ask.yes} danger busy={busy} error={error} onClose={() => setAsking(false)} onYes={() => void onConfirm().then((ok) => ok && setAsking(false))}>
          {ask.text}
        </Confirm>
      )}
    </>
  );
}

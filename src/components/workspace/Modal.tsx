"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";

/**
 * A window over the page, on the browser's own <dialog>: the keyboard stays inside it, Escape
 * closes it and focus goes back to where it was. Mount it to open it.
 * `busy` keeps it open while work that cannot be picked up again is running.
 */
export function Modal({
  title,
  sub,
  onClose,
  children,
  footer,
  wide,
  busy,
  className,
}: {
  title: string;
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  busy?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const d = ref.current;
    const from = document.activeElement as HTMLElement | null;
    if (d && !d.open) d.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      d?.close();
      // by now the window has left the page, and the browser gives focus back only to one that is still there
      if (from?.isConnected && (!document.activeElement || document.activeElement === document.body)) from.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close.current();
      }}
      // a press that starts and ends on the backdrop, not a text selection dragged out of the window
      onPointerDown={(e) => {
        if (e.target === ref.current && !busy) {
          const up = (u: PointerEvent) => u.target === ref.current && close.current();
          window.addEventListener("pointerup", up, { once: true });
        }
      }}
      className={cn(
        "pop m-auto max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-hidden !rounded-3xl p-0 text-ink backdrop:bg-[rgb(30_42_60/0.42)] max-sm:mb-3 fold:ml-[calc(50vw+0.75rem)] fold:mr-3 fold:w-auto",
        wide ? "max-w-[880px]" : "max-w-[540px]",
        className,
      )}
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-start gap-3 px-5 pb-3 pt-5 sm:px-7 sm:pt-6 short:pb-1 short:pt-3">
          <div className="min-w-0 flex-1">
            <h2 id={id} className="text-xl font-semibold">
              {title}
            </h2>
            {sub && <div className="mt-0.5 text-sm text-ink-2">{sub}</div>}
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="ปิด" className="-mr-1.5 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-full bg-n-100 text-ink transition-colors hover:bg-n-200 disabled:opacity-30">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-7 sm:pb-7">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 px-5 pb-5 pt-2 max-sm:[&>*]:flex-1 sm:px-7 sm:pb-6 short:py-2">{footer}</div>}
      </div>
    </dialog>
  );
}

/** a bar for work that takes a while, with what is happening in words */
export function Progress({ pct, label }: { pct: number; label: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span role="status">{label}</span>
        <span className="tnum text-ink-2">{Math.round(pct)}%</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-n-100" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className="h-full w-full origin-left rounded-full bg-ink transition-transform" style={{ transform: `scaleX(${Math.max(0, Math.min(100, pct)) / 100})` }} />
      </div>
    </div>
  );
}

/** something went wrong, in the server's own words */
export function Problem({ children, className }: { children: ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={cn("rounded-2xl bg-bad-tint px-4 py-3 text-sm text-bad", className)}>
      {children}
    </p>
  );
}

/** asks before a step that cannot be taken back */
export function Confirm({
  title,
  children,
  yes,
  danger,
  busy,
  error,
  onYes,
  onClose,
}: {
  title: string;
  children: ReactNode;
  yes: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังก่อน
          </Button>
          <Button variant={danger ? "delete" : "ink"} busy={busy} onClick={onYes}>
            {yes}
          </Button>
        </>
      }
    >
      <div className="text-base text-n-700">{children}</div>
      <Problem className="mt-4">{error}</Problem>
    </Modal>
  );
}

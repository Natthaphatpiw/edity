"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Modal, Problem } from "@/components/workspace/Modal";

/**
 * Every money decision goes through this window: it repeats the amount and who it is for, and
 * stays open with the server's words when something goes wrong.
 */
export function ConfirmMoney({
  title,
  sub,
  who,
  amount,
  amountLabel,
  rows = [],
  children,
  check,
  send,
  action,
  danger,
  onDone,
  onClose,
}: {
  title: string;
  sub?: ReactNode;
  who: string;
  amount: string;
  amountLabel: string;
  rows?: [string, ReactNode][];
  children?: ReactNode;
  /** what is still missing, in words; null = ready */
  check?: () => string | null;
  send: () => Promise<unknown>;
  action: string;
  danger?: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    if (busy) return;
    const missing = check?.() ?? null;
    setError(missing);
    if (missing) return;
    setBusy(true);
    try {
      await send();
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      sub={sub}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            กลับไปตรวจ
          </Button>
          <Button variant={danger ? "delete" : "ink"} onClick={() => void go()} disabled={busy}>
            {busy ? "กำลังบันทึก" : action}
          </Button>
        </>
      }
    >
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-2xl bg-n-100 px-4 py-3.5 text-sm sm:text-base sm:grid-cols-[8.5rem_minmax(0,1fr)]">
        <dt className="text-ink-2">{amountLabel}</dt>
        <dd className="tnum text-2xl font-semibold leading-tight">{amount}</dd>
        <dt className="text-ink-2">ของใคร</dt>
        <dd className="break-words font-medium">{who}</dd>
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-2">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {children && <div className="mt-4 grid gap-4">{children}</div>}
      {error && <Problem className="mt-4">{error}</Problem>}
    </Modal>
  );
}

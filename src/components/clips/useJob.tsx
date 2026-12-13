"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { needsPlan, outOfCredits } from "@/lib/api/client";
import { useCheckout } from "@/lib/billing/checkout-store";
import { Button } from "@/components/ui/Button";
import { Problem, Progress } from "@/components/workspace/Modal";

export interface JobContext {
  signal: AbortSignal;
  step: (label: string, pct: number) => void;
}

/** one long piece of work at a time (rendering, uploading), with its progress, its error and a way to stop it */
export function useJob(onBusy?: (busy: boolean) => void) {
  const [job, setJob] = useState<{ label: string; pct: number } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const ac = useRef<AbortController | null>(null);
  const busy = useRef(onBusy);
  useEffect(() => {
    busy.current = onBusy;
  });
  useEffect(() => () => ac.current?.abort(), []);

  const run = useCallback(async (label: string, work: (c: JobContext) => Promise<void>) => {
    if (ac.current) return false;
    const mine = new AbortController();
    ac.current = mine;
    // an upload can report its last bit of progress after the work is over: that must not bring the bar back
    const live = () => ac.current === mine && !mine.signal.aborted;
    setError(null);
    setJob({ label, pct: 0 });
    busy.current?.(true);
    try {
      await work({ signal: mine.signal, step: (l, pct) => live() && setJob({ label: l, pct }) });
      return true;
    } catch (e) {
      if (!mine.signal.aborted) setError(e);
      return false;
    } finally {
      ac.current = null;
      setJob(null);
      busy.current?.(false);
    }
  }, []);
  return { job, error, run, cancel: () => ac.current?.abort(), clearError: () => setError(null) };
}

export function JobStatus({ job, error, cancel, onPaid }: { job: { label: string; pct: number } | null; error: unknown; cancel: () => void; onPaid?: () => void }) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  if (job)
    return (
      <div className="rounded-[14px] bg-n-50 px-4 py-3.5">
        <Progress label={job.label} pct={job.pct} />
        <p className="mt-2 flex items-center justify-between gap-3 text-[13px] text-ink-2">
          เปิดหน้านี้ค้างไว้จนเสร็จ
          <button type="button" onClick={cancel} className="min-h-9 font-medium text-ink underline-offset-4 hover:underline">
            ยกเลิก
          </button>
        </p>
      </div>
    );
  if (!error) return null;
  const plan = needsPlan(error);
  return (
    <div>
      <Problem>{(error as Error).message || "ทำไม่สำเร็จ ลองอีกครั้ง"}</Problem>
      {(plan || outOfCredits(error)) && (
        <Button size="sm" className="mt-2" onClick={() => openCheckout(plan ? { kind: "pro_plan", heading: "Edity Pro", onSuccess: onPaid } : { kind: "credits", onSuccess: onPaid })}>
          {plan ? "ดูแพ็กเกจ Pro" : "เติมเครดิต"}
        </Button>
      )}
    </div>
  );
}

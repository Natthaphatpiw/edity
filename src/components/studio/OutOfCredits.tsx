"use client";

/**
 * The studio without enough credits. Nothing chosen so far is lost: pay here and the clip is cut,
 * or see the first 15 seconds of it first (once in a while per account, the server decides).
 */
import { useApi } from "@/lib/api/hooks";
import type { User } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { Button } from "@/components/ui/Button";
import { Problem } from "@/components/workspace/Modal";
import { Stage } from "./Stage";

export function OutOfCredits({
  user,
  message,
  typical,
  canPreview,
  onPaid,
  onPreview,
  onManual,
  onBack,
  backLabel,
}: {
  user: User | null;
  /** what the server said, e.g. why a free preview is not possible now */
  message?: string | null;
  typical: number | null;
  /** there are files here that have not been cut yet */
  canPreview: boolean;
  onPaid: () => void;
  onPreview: () => void;
  onManual?: () => void;
  onBack: () => void;
  backLabel: string;
}) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  const suspended = user?.status === "suspended";
  const free = useApi<{ available: boolean; nextAt: string | null }>(user && !suspended && canPreview ? "/v1/ai/preview" : null, [user?.credits]);
  const back = (
    <Button variant="quiet" size="sm" className="mt-3" onClick={onBack}>
      {backLabel}
    </Button>
  );
  if (suspended)
    return (
      <Stage star title="บัญชีนี้ถูกพักการใช้ AI" sub="ติดต่อทีม Edity เพื่อเปิดใช้อีกครั้ง ระหว่างนี้ตัดต่อเองและใช้เทมเพลตได้ตามปกติ">
        {onManual && (
          <Button size="lg" variant="line" className="mt-6 max-sm:w-full" onClick={onManual}>
            ตัดต่อเองใน Editor
          </Button>
        )}
        <div>{back}</div>
      </Stage>
    );
  const balance = Math.max(0, user?.credits ?? 0);
  return (
    <Stage
      star
      title="เครดิตไม่พอสำหรับคลิปนี้"
      sub={
        <>
          {typical ? `คลิปหนึ่งใช้ราว ${typical} เครดิต ตอนนี้มี ${balance.toLocaleString("th-TH")} เครดิต` : `ตอนนี้มี ${balance.toLocaleString("th-TH")} เครดิต`} {canPreview ? "คลิปที่เลือกไว้ยังอยู่ครบ" : "งานที่ทำไว้ยังอยู่ครบ"}
        </>
      }
    >
      <div className="mt-6 grid gap-2.5">
        <Button size="lg" onClick={() => openCheckout({ kind: "credits", sub: canPreview ? "จ่ายแล้ว Edity ตัดคลิปนี้ต่อให้ทันที" : undefined, onSuccess: onPaid })}>
          {canPreview ? "เติมเครดิตแล้วตัดต่อเลย" : "เติมเครดิต"}
        </Button>
        {onManual && (
          <Button size="lg" variant="line" onClick={onManual}>
            ตัดต่อเองใน Editor ไม่ใช้เครดิต
          </Button>
        )}
      </div>
      {canPreview && free.data?.available && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-note-sky p-4 text-left text-note-ink sm:px-5">
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-medium">ขอดูก่อนได้ 15 วินาทีแรก ไม่คิดเงิน</p>
            <p className="mt-0.5 text-sm">Edity ตัดช่วงต้นของคลิปให้ดู มีลายน้ำ ถ้าชอบค่อยเติมเครดิตแล้วตัดทั้งคลิป</p>
          </div>
          <Button variant="line" className="[--raise:var(--n-0)] max-sm:w-full" onClick={onPreview}>
            ดูตัวอย่างฟรี
          </Button>
        </div>
      )}
      {canPreview && free.data && !free.data.available && free.data.nextAt && (
        <p className="mt-4 text-sm text-ink-2">ใช้ตัวอย่างฟรีไปแล้ว ดูตัวอย่างฟรีได้อีกครั้งวันที่ {new Date(free.data.nextAt).toLocaleDateString("th-TH", { day: "numeric", month: "long" })}</p>
      )}
      <Problem className="mt-4 text-left">{message}</Problem>
      {back}
    </Stage>
  );
}

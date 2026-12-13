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
    <button type="button" onClick={onBack} className="mt-6 min-h-10 text-sm text-ink-2 underline-offset-4 hover:underline">
      {backLabel}
    </button>
  );
  if (suspended)
    return (
      <div className="mx-auto max-w-[560px] px-4 py-14">
        <h1 className="text-[1.6rem] font-bold leading-snug">บัญชีนี้ถูกพักการใช้ AI</h1>
        <p className="mt-2 text-ink-2">ติดต่อทีม Edity เพื่อเปิดใช้อีกครั้ง ระหว่างนี้ตัดต่อเองและใช้เทมเพลตได้ตามปกติ</p>
        {onManual && (
          <Button variant="line" className="mt-6" onClick={onManual}>
            ตัดต่อเองใน Editor
          </Button>
        )}
        {back}
      </div>
    );
  const balance = Math.max(0, user?.credits ?? 0);
  return (
    <div className="mx-auto max-w-[560px] px-4 py-14">
      <h1 className="text-[1.6rem] font-bold leading-snug">เครดิตไม่พอสำหรับคลิปนี้</h1>
      <p className="mt-2 text-ink-2">
        {typical ? `คลิปหนึ่งใช้ราว ${typical} เครดิต ตอนนี้มี ${balance}` : `ตอนนี้มี ${balance} เครดิต`} {canPreview ? "คลิปที่เลือกไว้ยังอยู่ครบ" : "งานที่ทำไว้ยังอยู่ครบ"}
      </p>
      <div className="mt-6 grid gap-3">
        <Button size="lg" onClick={() => openCheckout({ kind: "credits", sub: canPreview ? "จ่ายแล้ว Edity ตัดคลิปนี้ต่อให้ทันที" : undefined, onSuccess: onPaid })}>
          {canPreview ? "เติมเครดิตแล้วตัดต่อเลย" : "เติมเครดิต"}
        </Button>
        {canPreview && free.data?.available && (
          <div className="rounded-[16px] border border-line px-4 py-4">
            <p className="text-[15px] font-semibold">ขอดูก่อนได้ 15 วินาทีแรก ไม่คิดเงิน</p>
            <p className="mt-1 text-[14px] leading-relaxed text-ink-2">Edity ตัดช่วงต้นของคลิปให้ดู มีลายน้ำ ถ้าชอบค่อยเติมเครดิตแล้วตัดทั้งคลิป</p>
            <Button variant="line" className="mt-3" onClick={onPreview}>
              ดูตัวอย่างฟรี
            </Button>
          </div>
        )}
        {canPreview && free.data && !free.data.available && free.data.nextAt && (
          <p className="text-[14px] text-ink-2">ใช้ตัวอย่างฟรีไปแล้ว ดูตัวอย่างฟรีได้อีกครั้งวันที่ {new Date(free.data.nextAt).toLocaleDateString("th-TH", { day: "numeric", month: "long" })}</p>
        )}
        {onManual && (
          <Button variant="quiet" onClick={onManual}>
            ตัดต่อเองใน Editor ไม่ใช้เครดิต
          </Button>
        )}
      </div>
      <Problem className="mt-4">{message}</Problem>
      {back}
    </div>
  );
}

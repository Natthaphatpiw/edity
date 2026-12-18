"use client";

import type { More } from "@/lib/api/pages";
import { cn } from "@/lib/util/format";
import { Button } from "./Button";

const n = (x: number) => x.toLocaleString("th-TH");

/**
 * The end of a list that comes in pages: how far it got and a button for the rest. Nothing at all
 * once everything is on screen. `unit` is the counting word of the rows ("คน", "ออเดอร์"); `small` is
 * for a list inside a form or a panel.
 */
export function LoadMore({ more, unit = "รายการ", small, className }: { more: More; unit?: string; small?: boolean; className?: string }) {
  if (!more.left) return null;
  return (
    <div className={cn("flex flex-col items-center text-center", small ? "mt-3 gap-1.5" : "mt-5 gap-2.5", className)}>
      {more.error && (
        <p role="alert" className="text-sm text-bad">
          โหลดส่วนที่เหลือไม่ได้ {more.error}
        </p>
      )}
      <Button variant="line" size={small ? "sm" : "md"} aria-disabled={more.busy} onClick={more.load}>
        {more.busy ? "กำลังโหลด" : more.error ? "ลองอีกครั้ง" : "ดูเพิ่ม"}
      </Button>
      <p role="status" className={cn("tnum text-ink-2", small ? "text-xs" : "text-sm")}>
        แสดงอยู่ {n(more.shown)} จาก {n(more.total)} {unit}
      </p>
    </div>
  );
}

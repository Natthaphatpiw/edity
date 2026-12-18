"use client";

/** What the smaller AI tools say about a request that outlives the page (lib/ai/held-tools.ts): one wording for all of them. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signInHref } from "@/lib/api/client";
import type { Stopped, Trouble } from "@/lib/ai/held-tools";
import { useCheckout } from "@/lib/billing/checkout-store";
import { cn } from "@/lib/util/format";
import { Button, buttonClass } from "@/components/ui/Button";

const WORDS: Record<Trouble, { line?: string; action: string }> = {
  failed: { line: "ครั้งนี้ไม่คิดเครดิต", action: "ลองอีกครั้ง" },
  credits: { line: "เติมเครดิตแล้วทำต่อได้เลย", action: "ทำต่อ" },
  expired: { line: "ผลจาก AI เก็บไว้ 7 วัน เริ่มใหม่ได้ แต่ต้องใช้เครดิตอีกครั้ง", action: "เริ่มใหม่" },
  offline: { line: "งานที่ค้างไว้ยังอยู่ ตรวจอินเทอร์เน็ตแล้วลองใหม่", action: "ลองอีกครั้ง" },
  signin: { line: "งานที่ค้างไว้ยังอยู่ เข้าสู่ระบบแล้วทำต่อได้", action: "ลองอีกครั้ง" },
};
const TITLE: Partial<Record<Trouble, string>> = { expired: "งานนี้หมดอายุแล้ว", offline: "ติดต่อเซิร์ฟเวอร์ไม่ได้" };

/** under the progress of a request that is written down */
export const MayClose = ({ what, className }: { what: string; className?: string }) => <p className={cn("text-sm text-ink-2", className)}>ปิดหน้านี้ไปก่อนได้ กลับมาแล้ว{what}จะรออยู่ที่นี่</p>;

/** a request that stopped: what happened, and a way to go on or to leave it */
export function ToolStopped({ stopped, asked, onAgain, onLeave, small, className }: { stopped: Stopped; asked?: string; onAgain: () => void; onLeave: () => void; small?: boolean; className?: string }) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  const here = usePathname();
  const { state, message } = stopped;
  const w = WORDS[state];
  const bad = state === "failed";
  return (
    <div role="alert" className={cn("w-full rounded-2xl px-4 py-3 text-sm", bad ? "bg-bad-tint text-bad" : "bg-n-100 text-ink", small && "px-3 text-xs", className)}>
      <p className="break-words font-medium">{TITLE[state] ?? message}</p>
      {asked && stopped.resumed && <p className={cn("mt-0.5 line-clamp-2 break-words", !bad && "text-ink-2")}>ที่ขอไว้: {asked}</p>}
      {w.line && <p className={cn("mt-0.5", !bad && "text-ink-2")}>{w.line}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {state === "signin" ? (
          <Link href={signInHref(here)} className={buttonClass("line", "sm")}>
            เข้าสู่ระบบ
          </Link>
        ) : (
          <>
            {state === "credits" && (
              <Button size="sm" onClick={() => openCheckout({ kind: "credits", onSuccess: onAgain })}>
                เติมเครดิต
              </Button>
            )}
            <Button size="sm" variant="line" onClick={onAgain}>
              {w.action}
            </Button>
          </>
        )}
        <Button size="sm" variant="quiet" onClick={onLeave}>
          ไม่ทำต่อ
        </Button>
      </div>
    </div>
  );
}

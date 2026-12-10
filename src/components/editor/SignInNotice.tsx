"use client";

import Link from "next/link";
import { Coins, LogIn } from "lucide-react";
import { signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";

const box = "mb-2 rounded-lg border border-ed-line bg-white/[0.04] px-3 py-2.5 text-[12px] leading-relaxed text-ed-text";
const link = "mt-1.5 inline-flex items-center gap-1 font-semibold text-ed-accent underline-offset-4 hover:underline";

/**
 * The AI tools need an account. Shown in the editor's AI panels while signed out; the project
 * is saved in this browser, so leaving for the sign-in page and coming back loses nothing.
 */
export function SignInNotice({ what }: { what: string }) {
  return (
    <div className={box}>
      <p>{what} ต้องเข้าสู่ระบบก่อน สมัครใหม่ได้เครดิตฟรี งานในหน้านี้บันทึกในเครื่องไว้แล้ว ส่วนการตัดต่อเองใช้ได้โดยไม่ต้องมีบัญชี</p>
      <Link href={signInHref("/editor")} className={link}>
        <LogIn size={13} />
        เข้าสู่ระบบหรือสมัครฟรี
      </Link>
    </div>
  );
}

/** the account cannot start AI work now: out of credits, or paused. Renders nothing otherwise. */
export function CreditsNotice() {
  const user = useSession((s) => s.user);
  if (!user || user.status === "trial") return null;
  const paused = user.status === "suspended";
  if (!paused && user.credits > 0) return null;
  return (
    <div className={box}>
      <p>{paused ? "บัญชีนี้ถูกพักการใช้ AI ไว้ ติดต่อทีม Edity" : "เครดิตหมดแล้ว AI จะทำงานต่อเมื่อเติมเครดิต"} ระหว่างนี้ตัดต่อเองได้ตามปกติ</p>
      <Link href="/account#credits" target="_blank" className={link}>
        <Coins size={13} />
        ดูเครดิต
      </Link>
    </div>
  );
}

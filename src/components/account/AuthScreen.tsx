"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Auth } from "@/components/auth/auth";
import { Note } from "@/components/ui/Note";
import { aiStatus } from "@/lib/api/ai";
import { AUTH_ENTRY, AUTH_TITLES, safeNext } from "@/lib/auth/paths";
import { AuthUi } from "./AuthUi";

/** apps that open links in their own browser, where Google refuses to sign people in */
function inAppBrowser() {
  const ua = navigator.userAgent;
  if (/\bLine\//i.test(ua)) return "LINE";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return "TikTok";
  return null;
}

const noSubscribe = () => () => undefined;

export function AuthScreen({ path, google }: { path: string; google: boolean }) {
  const [bonus, setBonus] = useState<number | null>(null);
  // known only in the browser: the server renders without the hint
  const app = useSyncExternalStore(noSubscribe, inAppBrowser, () => null);

  useEffect(() => {
    let live = true;
    aiStatus()
      .then((s) => live && setBonus(s.credits?.signupBonus ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // where to go afterwards: read here so the server and the browser render the same links
  // (?next= is what links to the old /login page carried)
  const query = useSearchParams();
  const next = safeNext(query.get("redirectTo") ?? query.get("next"));

  const entry = AUTH_ENTRY.has(path);

  return (
    <AuthUi google={google} redirectTo={next}>
      <div
        className={
          entry
            ? "mx-auto grid max-w-[1040px] grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] md:py-16"
            : "mx-auto max-w-[452px] px-4 py-10 sm:px-6 md:py-16"
        }
      >
        <div className="min-w-0">
          <h1 className="sr-only">{AUTH_TITLES[path]}</h1>
          {entry && google && app && (
            <p className="mb-4 rounded-[12px] bg-warn-tint px-4 py-3 text-[14px] leading-relaxed text-warn">
              กำลังเปิดในแอป {app} ซึ่ง Google ไม่ให้เข้าสู่ระบบจากในแอป ใช้รหัสทางอีเมลหรือรหัสผ่านได้เลย หรือเปิดหน้านี้ใน Chrome หรือ Safari เพื่อใช้ Google
            </p>
          )}
          <Auth path={path} socialPosition="top" className="max-w-none" />
          {entry && (
            <p className="mt-4 text-[13.5px] leading-relaxed text-ink-2">
              {path === "sign-up" ? "เมื่อสมัครสมาชิก" : "เมื่อเข้าสู่ระบบ"} ถือว่าคุณยอมรับ
              <Link href="/terms" className="whitespace-nowrap font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                ข้อตกลงการใช้งาน
              </Link>{" "}
              และรับทราบ
              <Link href="/privacy" className="whitespace-nowrap font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                นโยบายความเป็นส่วนตัว
              </Link>
            </p>
          )}
        </div>

        {entry && (
          <aside aria-labelledby="auth-why" className="md:pt-3">
            <h2 id="auth-why" className="text-[15px] font-semibold">
              มีบัญชีแล้วได้อะไร
            </h2>
            <ul className="mt-6 grid max-w-[460px] grid-cols-2 gap-x-5 gap-y-6">
              <Note as="li" tone="lime" tilt={-1.2}>
                {bonus ? `สมัครใหม่ได้ ${bonus} เครดิตฟรี ไว้ให้ AI ตัดคลิป` : "สมัครใหม่ได้เครดิตฟรี ไว้ให้ AI ตัดคลิป"}
              </Note>
              <Note as="li" tone="sky" tilt={1.1}>
                Edity จำสไตล์การตัดของคุณ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ
              </Note>
              <Note as="li" tone="white" tilt={-0.6}>
                ขั้นตอนที่ AI ทำไม่สำเร็จ ไม่คิดเครดิต
              </Note>
              <Note as="li" tone="sky" tilt={1.4}>
                ซื้อขายเทมเพลต จ้างและรับงานได้ในบัญชีเดียว
              </Note>
            </ul>
            <p className="mt-7 max-w-[44ch] text-[14px] leading-relaxed text-ink-2">
              เทมเพลตและการตัดต่อเองใช้ได้เลยโดยไม่ต้องมีบัญชี{" "}
              <Link href="/editor" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                เปิด Editor
              </Link>{" "}
              หรือ{" "}
              <Link href="/templates" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                ดูเทมเพลต
              </Link>
            </p>
          </aside>
        )}
      </div>
    </AuthUi>
  );
}

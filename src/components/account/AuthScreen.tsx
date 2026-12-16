"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Auth } from "@/components/auth/auth";
import { Duo } from "@/components/ui/Duo";
import { Page } from "@/components/ui/PageHead";
import { Star } from "@/components/ui/Star";
import { aiStatus } from "@/lib/api/ai";
import { AUTH_ENTRY, AUTH_TITLES, safeNext } from "@/lib/auth/paths";
import { cn } from "@/lib/util/format";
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
      <Page className="!pt-0 low:!pt-6">
        <h1 className="sr-only">{AUTH_TITLES[path]}</h1>
        {entry ? (
          <div className="mx-auto max-w-[27rem] lg:max-w-[60rem]">
            <Stand className="lg:justify-end lg:pr-[calc(25%-100px)]" />
            <div className="card relative grid grid-cols-[minmax(0,1fr)] overflow-hidden !p-0 lg:grid-cols-2">
              <div className="min-w-0 px-5 py-6 sm:px-9 sm:py-8">
                {google && app && (
                  <p className="mb-5 rounded-xl bg-warn-tint px-4 py-3 text-sm leading-relaxed text-warn">
                    กำลังเปิดในแอป {app} ซึ่ง Google ไม่ให้เข้าสู่ระบบจากในแอป ใช้รหัสทางอีเมลหรือรหัสผ่านได้เลย หรือเปิดหน้านี้ใน Chrome หรือ Safari เพื่อใช้ Google
                  </p>
                )}
                <Auth path={path} socialPosition="top" className={FLAT} />
                <p className="mt-5 text-center text-sm leading-relaxed text-ink-2">
                  {path === "sign-up" ? "เมื่อสมัครสมาชิก" : "เมื่อเข้าสู่ระบบ"} ถือว่าคุณยอมรับ
                  <Link href="/terms" className={link}>
                    ข้อตกลงการใช้งาน
                  </Link>{" "}
                  และรับทราบ
                  <Link href="/privacy" className={link}>
                    นโยบายความเป็นส่วนตัว
                  </Link>
                </p>
              </div>

              <aside aria-labelledby="auth-why" className="flex flex-col bg-[linear-gradient(180deg,#e8f3fd,#d6eafa)] px-5 py-6 sm:px-9 sm:py-8">
                <h2 id="auth-why" className="text-xl font-semibold">
                  มีบัญชีแล้วได้อะไร
                </h2>
                <ul className="mt-2 divide-y divide-ink/8">
                  {(
                    [
                      ["gift", bonus ? `สมัครใหม่ได้ ${bonus} เครดิตฟรี ไว้ให้ AI ตัดคลิป` : "สมัครใหม่ได้เครดิตฟรี ไว้ให้ AI ตัดคลิป"],
                      ["scissors", "Edity จำสไตล์การตัดของคุณ ครั้งหน้าไม่ต้องส่งคลิปตัวอย่างซ้ำ"],
                      ["receipt", "ขั้นตอนที่ AI ทำไม่สำเร็จ ไม่คิดเครดิต"],
                      ["store", "ซื้อขายเทมเพลต จ้างและรับงานได้ในบัญชีเดียว"],
                    ] as const
                  ).map(([icon, x]) => (
                    <li key={icon} className="flex items-start gap-3.5 py-3.5 text-n-700">
                      <Duo name={icon} size={24} />
                      <span className="min-w-0">{x}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto pt-5 text-sm text-n-700">
                  เทมเพลตและการตัดต่อเองใช้ได้เลยโดยไม่ต้องมีบัญชี{" "}
                  <Link href="/editor" className={link}>
                    เปิด Editor
                  </Link>{" "}
                  หรือ{" "}
                  <Link href="/templates" className={link}>
                    ดูเทมเพลต
                  </Link>
                </p>
              </aside>
            </div>
          </div>
        ) : PASSING.has(path) ? (
          // nothing to fill in: the screen works for a moment and moves on
          <div className="card mx-auto mt-10 flex max-w-[27rem] flex-col items-center gap-4 !py-10 text-center">
            <p className="text-xl font-semibold" aria-hidden>
              {AUTH_TITLES[path]}
            </p>
            <Auth path={path} className="size-6" />
          </div>
        ) : (
          <div className="mx-auto max-w-[27rem]">
            <Stand />
            <Auth path={path} socialPosition="top" className="max-w-none [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(8)]" />
          </div>
        )}
      </Page>
    </AuthUi>
  );
}

const PASSING = new Set(["sign-out", "redirect"]);

const link = "whitespace-nowrap font-medium text-sky-deep hover:text-ink hover:underline";

/** the form draws its own card; on the wide screens it sits inside ours, so its own frame goes */
const FLAT = "max-w-none gap-5 overflow-visible rounded-none! border-0! bg-none! p-0! shadow-none! [--card-spacing:0px] sm:[--card-spacing:0px]";

/** น้อง Edity looking over the card: the picture ends where the card begins */
function Stand({ className }: { className?: string }) {
  return (
    <div className={cn("flex h-32 items-end justify-center overflow-hidden low:hidden md:h-40", className)}>
      <Star size={200} priority className="-mb-11 max-md:!w-40 max-md:-mb-9" />
    </div>
  );
}

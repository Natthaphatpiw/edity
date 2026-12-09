"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { DemoSignIn } from "@/components/shell/DemoSignIn";
import { Note } from "@/components/ui/Note";
import { useSession } from "@/lib/api/session";
import { buttonClass } from "@/components/ui/Button";
import Link from "next/link";

const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/account");

export function LoginPanel() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const user = useSession((s) => s.user);
  const ready = useSession((s) => s.ready);

  return (
    <div className="mx-auto grid max-w-[1040px] grid-cols-[minmax(0,1fr)] gap-12 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:py-16">
      <div>
        <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.4rem]">เข้าสู่ระบบ Edity</h1>
        <p className="mt-2 max-w-[52ch] text-ink-2">บัญชีเดียวใช้ได้ทั้งตัดคลิป ซื้อขายเทมเพลต และจ้างหรือรับงานครีเอเตอร์</p>
        <div className="mt-8 max-w-[560px]">
          {ready && user ? (
            <div className="rounded-[16px] border border-line bg-white p-5">
              <p className="text-[15px]">
                เข้าสู่ระบบอยู่แล้วในชื่อ <b className="font-semibold">{user.name}</b>
              </p>
              <Link href={next} className={buttonClass("ink", "md") + " mt-4"}>
                ไปต่อ
              </Link>
            </div>
          ) : (
            <DemoSignIn onDone={() => router.replace(next)} />
          )}
          <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line-2 pt-5 text-[13px] text-muted">
            <span>เข้าสู่ระบบด้วย LINE หรือ Google จะเปิดให้ใช้เร็ว ๆ นี้</span>
          </div>
        </div>
      </div>

      <aside aria-label="สิ่งที่ Edity จะจำ" className="md:pt-4">
        <p className="text-[15px] font-semibold">เข้าสู่ระบบแล้ว Edity จดอะไรไว้บ้าง</p>
        <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-6">
          <Note as="li" tone="sky" tilt={-1.3}>
            สไตล์จากคลิปตัวอย่างที่คุณบันทึก
          </Note>
          <Note as="li" tone="lime" tilt={1.1}>
            คำตอบที่คุณเลือกตอน Edity ถาม
          </Note>
          <Note as="li" tone="white" tilt={-0.6}>
            สิ่งที่คุณขอให้แก้บ่อย ๆ
          </Note>
          <Note as="li" tone="sky" tilt={1.5}>
            โน้ตที่คุณเขียนบอกเอง
          </Note>
        </ul>
        <p className="mt-6 max-w-[42ch] text-[14px] leading-relaxed text-ink-2">
          ทุกข้อเปิดดู แก้ หรือลบได้ที่หน้าบัญชี และสั่งให้ลืมทั้งหมดได้ในปุ่มเดียว
        </p>
      </aside>
    </div>
  );
}

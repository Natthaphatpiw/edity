import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { LEGAL, filled } from "@/lib/site/legal";

const COLS = [
  {
    title: "สำหรับครีเอเตอร์",
    links: [
      ["/studio", "ตัดคลิปด้วย AI"],
      ["/templates", "เทมเพลต"],
      ["/jobs", "หางานจากแบรนด์"],
      ["/hub", "Creator Hub"],
      ["/hub/planner", "แพลนเนอร์งานและรายรับ"],
    ],
  },
  {
    title: "สำหรับนายจ้าง",
    links: [
      ["/employer", "เริ่มที่หน้าสำหรับนายจ้าง"],
      ["/employer/find", "ให้ AI ช่วยหาครีเอเตอร์"],
      ["/hire", "ดูบริการและราคา"],
      ["/employer/jobs/new", "ลงประกาศงาน"],
      ["/#safe-pay", "Safe Pay ทำงานยังไง"],
    ],
  },
  {
    title: "บัญชี",
    links: [
      ["/account#credits", "เครดิตของฉัน"],
      ["/account#memory", "สิ่งที่ AI จำเกี่ยวกับคุณ"],
      ["/account#orders", "ออเดอร์ของฉัน"],
      ["/editor", "เปิด Editor"],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line pb-24 lg:pb-8">
      <div className="mx-auto grid max-w-[1240px] gap-x-10 gap-y-8 px-4 pb-8 pt-12 sm:px-6 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-ink-2">Create more. Edit less.</p>
          <p className="mt-6 max-w-xs text-[13px] leading-relaxed text-muted">
            เวอร์ชันทดลอง: การชำระเงินค่าเทมเพลตและค่าจ้างเป็นการจำลอง และโปรไฟล์ครีเอเตอร์ที่ติดป้าย “ตัวอย่าง” เป็นข้อมูลสาธิต
          </p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-semibold">{c.title}</p>
            <ul className="mt-1.5 md:mt-2">
              {c.links.map(([href, label]) => (
                <li key={href}>
                  {/* a row of its own: 44px to tap on a phone, 32px with a mouse */}
                  <Link href={href} className="inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-ink hover:underline md:min-h-8">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-6 border-t border-line-2 px-4 pt-3 text-[13px] text-ink-2 sm:px-6 md:pt-4">
        <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          ข้อตกลงการใช้งาน
        </Link>
        <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          นโยบายความเป็นส่วนตัว
        </Link>
        {filled(LEGAL.operator) && <span className="md:ml-auto">ให้บริการโดย {LEGAL.operator}</span>}
      </div>
    </footer>
  );
}

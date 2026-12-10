import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

const COLS = [
  {
    title: "สำหรับครีเอเตอร์",
    links: [
      ["/studio", "ตัดคลิปด้วย AI"],
      ["/templates", "เทมเพลต"],
      ["/templates/new", "สร้างเทมเพลตขาย"],
      ["/jobs", "หางานจากแบรนด์"],
    ],
  },
  {
    title: "สำหรับแบรนด์",
    links: [
      ["/hire", "ค้นหาครีเอเตอร์"],
      ["/jobs/new", "ลงประกาศงาน"],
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
    <footer className="mt-24 border-t border-line pb-24 md:pb-10">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.3fr_repeat(3,1fr)]">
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
            <ul className="mt-3 space-y-2">
              {c.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-sm text-ink-2 hover:text-ink hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}

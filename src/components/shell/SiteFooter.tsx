import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { LEGAL, filled } from "@/lib/site/legal";

/** two ways in, each one line of links: a visitor here already had the header and the page */
const ROWS: [string, [href: string, label: string][]][] = [
  [
    "ครีเอเตอร์",
    [
      ["/studio", "ตัดคลิปด้วย AI"],
      ["/templates", "เทมเพลต"],
      ["/editor", "Editor"],
      ["/jobs", "หางาน"],
      ["/hub", "Creator Hub"],
      ["/for-creators", "ราคาและวิธีใช้"],
    ],
  ],
  [
    "แบรนด์และร้านค้า",
    [
      ["/hire", "หาครีเอเตอร์"],
      ["/employer/jobs/new", "ลงประกาศงาน"],
      ["/employer", "พื้นที่นายจ้าง"],
      ["/#safe-pay", "Safe Pay"],
      ["/for-brands", "ราคาและวิธีทำงาน"],
    ],
  ],
];

const link = "inline-flex min-h-9 items-center hover:text-ink hover:underline pointer-coarse:min-h-11";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line pb-24 text-sm text-ink-2 lg:pb-8">
      <div className="mx-auto max-w-[1240px] px-4 pt-8 sm:px-6">
        {ROWS.map(([title, links]) => (
          <div key={title} className="flex flex-col gap-x-6 max-sm:mb-3 sm:flex-row">
            <p className="flex min-h-9 w-36 shrink-0 items-center font-semibold text-ink pointer-coarse:min-h-11">{title}</p>
            <ul className="flex flex-wrap gap-x-6">
              {links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className={link}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Logo className="mr-2" />
          <Link href="/terms" className={link}>
            ข้อตกลงการใช้งาน
          </Link>
          <Link href="/privacy" className={link}>
            นโยบายความเป็นส่วนตัว
          </Link>
          {filled(LEGAL.operator) && <span>ให้บริการโดย {LEGAL.operator}</span>}
          <span className="text-muted md:ml-auto">ข้อมูลที่ติดป้าย “ตัวอย่าง” เป็นข้อมูลสาธิต</span>
        </div>
      </div>
    </footer>
  );
}

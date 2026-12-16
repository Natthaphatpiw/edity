import Link from "next/link";
import { LEGAL, filled } from "@/lib/site/legal";

const LINKS: [href: string, label: string][] = [
  ["/templates", "เทมเพลต"],
  ["/for-creators", "ราคาและวิธีใช้"],
  ["/for-brands", "สำหรับแบรนด์"],
  ["/employer", "พื้นที่นายจ้าง"],
  ["/#safe-pay", "Safe Pay"],
  ["/terms", "ข้อตกลงการใช้งาน"],
  ["/privacy", "นโยบายความเป็นส่วนตัว"],
];

/** one hairline and one row of links: a visitor here already had the header and the page */
export function SiteFooter() {
  return (
    <footer className="wrap mt-14 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-ink-2 print:hidden">
      <div className="border-t border-n-200 pt-4 sm:px-2">
        <ul className="flex flex-wrap gap-x-6">
          {LINKS.map(([href, label]) => (
            <li key={href}>
              <Link href={href} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-muted">
          {filled(LEGAL.operator) && <>ให้บริการโดย {LEGAL.operator} </>}
          ข้อมูลที่ติดป้าย “ตัวอย่าง” เป็นข้อมูลสาธิต
        </p>
      </div>
    </footer>
  );
}

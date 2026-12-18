"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import type { AiProvider, PlanId, ReportOutcome, ReportReason, ReportTarget, UserStatus } from "@/lib/api/types";
import { REPORT_OUTCOMES, REPORT_REASONS, REPORT_TARGETS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Card";

/** what each kind of AI call in the credit history is, in plain Thai */
export const KIND_LABEL: Record<string, string> = {
  refine: "เกลาคำสั่ง",
  analyze: "ดูคลิปต้นฉบับ",
  assess: "ประเมินว่าต้องถามอะไร",
  clarify: "ถามกลับก่อนตัด",
  synthesize: "สรุปสิ่งที่ต้องการ",
  plan: "วางแผนตัดต่อ",
  review: "ตรวจงานก่อนส่ง",
  revise: "แก้ตามคำสั่ง",
  style: "จับสไตล์",
  "style-reference": "จับสไตล์จากคลิปตัวอย่าง",
  pictures: "อ่านรูปที่ผู้ใช้ใส่",
  overlays: "ดูคลิปเสริมที่ผู้ใช้ใส่",
  template: "สร้างเทมเพลต",
  match: "จับคู่ครีเอเตอร์",
  script: "เขียนสคริปต์",
  hooks: "คิดแบบเปิดคลิป",
  lemon8: "ทำเวอร์ชัน Lemon8",
  repurpose: "ทำเวอร์ชันเปิดคลิปใหม่หรือ Lemon8",
  brief: "ร่างบรีฟให้นายจ้าง",
  // the proposal coach and the bio coach are booked under the same name
  proposal: "ช่วยเขียนข้อเสนอและโปรไฟล์",
  image: "สร้างภาพด้วย AI",
  "image-openai": "สร้างภาพด้วย AI (OpenAI)",
  search: "ค้นหาภาพ",
  translate: "แปลคำค้นภาพ",
  grant: "เพิ่มหรือปรับเครดิต",
};
export const kindLabel = (k: string) => KIND_LABEL[k] ?? k;

/** the two quality modes, named as the creator sees them */
export const TIER_LABEL: Record<"pro" | "balanced" | "none", string> = { pro: "ละเอียดระดับโปร", balanced: "สมดุล", none: "ไม่แยกโหมด" };
export const PROVIDER_LABEL: Record<AiProvider, string> = { gemini: "Gemini", openai: "OpenAI" };

export const STATUS_LABEL: Record<UserStatus, string> = {
  standard: "ปกติ (หักเครดิต)",
  trial: "ทดลองใช้ฟรี",
  suspended: "พักการใช้ AI",
};
export const PLAN_LABEL: Record<PlanId, string> = { free: "ฟรี", pro: "Pro" };

/** a USD cost in baht, with satang for small amounts: ฿0.82, ฿32.10, ฿1,240 */
export const thb = (usd: number, rate: number) => baht(usd * rate, true);
/** an amount already in baht; prices drop ".00" unless `exact` */
export function baht(v: number, exact = false) {
  if (!exact && Number.isInteger(v)) return `${v < 0 ? "-" : ""}฿${Math.abs(v).toLocaleString("th-TH")}`;
  const digits = Math.abs(v) >= 1000 ? 0 : 2;
  return `${v < 0 ? "-" : ""}฿${Math.abs(v).toLocaleString("th-TH", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
/** $0.0123, $1.24, $1,240 */
export function usd(v: number) {
  const digits = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : 4;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits })}`;
}
export const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits)}%`;
// "+ 0" turns a negative zero into a plain one
export const num = (n: number) => (Math.round(n) + 0).toLocaleString("th-TH");
/** 1.2K, 34M (tokens) */
export function compact(n: number) {
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}
export function bytes(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}
/** "เมื่อ 5 นาทีที่แล้ว", "3 วันที่แล้ว" */
export function ago(iso: string | undefined, now = Date.now()) {
  if (!iso) return "ยังไม่เคย";
  const m = Math.floor((now - Date.parse(iso)) / 60_000);
  if (m < 1) return "เมื่อสักครู่";
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ชม. ที่แล้ว`;
  const d = Math.floor(h / 24);
  if (d < 60) return `${d} วันที่แล้ว`;
  return `${Math.floor(d / 30)} เดือนที่แล้ว`;
}

export const RANGES = [
  [7, "7 วัน"],
  [30, "30 วัน"],
  [90, "90 วัน"],
  [365, "1 ปี"],
] as const;

/** the date range of the admin pages, kept in the address (?days=) so a link keeps it */
export function useDays(): [number, (d: number) => void] {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const d = Number(sp.get("days"));
  const days = RANGES.some(([r]) => r === d) ? d : 30;
  const set = (v: number) => {
    const p = new URLSearchParams(sp.toString());
    if (v === 30) p.delete("days");
    else p.set("days", String(v));
    const q = p.toString();
    router.replace(q ? `${path}?${q}` : path, { scroll: false });
  };
  return [days, set];
}

export function RangePicker({ days, onChange }: { days: number; onChange: (d: number) => void }) {
  return (
    <div role="group" aria-label="ช่วงเวลา" className="inline-flex rounded-full bg-white/70 p-1">
      {RANGES.map(([d, label]) => (
        <button
          key={d}
          type="button"
          aria-pressed={days === d}
          onClick={() => onChange(d)}
          className={cn(
            "min-h-9 whitespace-nowrap rounded-full px-4 text-sm transition-colors pointer-coarse:min-h-11",
            days === d ? "bg-white font-medium text-ink shadow-knob" : "text-n-700 hover:text-ink",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** the figures at the top of a page: one card, its cells parted by hairlines */
export function Stats({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("card overflow-hidden !p-0", className)}>
      {/* every cell draws its top and left line; the first ones fall outside the card */}
      <dl className="-ml-px -mt-px grid grid-cols-2 @3xl:grid-cols-4">{children}</dl>
    </div>
  );
}

/** one figure: a label, the value, and one quiet line under it; sits inside `Stats` */
export function Stat({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 border-l border-t border-line-2 px-4 py-3.5 sm:px-5 sm:py-4", className)}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="tnum mt-0.5 break-words text-xl font-semibold leading-tight @3xl:text-2xl">{value}</dd>
      {sub && <dd className="tnum mt-1 text-sm leading-snug text-ink-2">{sub}</dd>}
    </div>
  );
}

/** a titled card of the console */
export function Panel({ title, sub, action, children, className }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("card min-w-0 sm:!p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 max-w-[68ch] text-sm text-ink-2">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** a table that scrolls inside its card while its head stays in view */
export function TableBox({ children, className, label = "ตาราง" }: { children: ReactNode; className?: string; label?: string }) {
  return (
    // in the tab order, so the arrow keys can scroll it without a mouse
    <div
      role="group"
      aria-label={label}
      tabIndex={0}
      className={cn(
        "relative overflow-auto overscroll-x-contain [&_tbody_tr:first-child]:border-t-0 [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-[1] [&_thead_th]:bg-white [&_thead_th]:shadow-[inset_0_-1px_0_var(--line-2)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** a part with nothing in it yet */
export function Nothing({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-n-100 px-4 py-4 text-sm text-ink-2">{children}</p>;
}

/** the one link at the right of a panel's first line */
export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-my-1.5 inline-flex min-h-10 items-center text-sm text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
      {children}
    </Link>
  );
}

/** a native select in the console's compact size */
export function Select({ className, ...rest }: ComponentProps<"select">) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        {...rest}
        className="h-11 w-full appearance-none rounded-full bg-raise pl-4 pr-9 text-sm text-ink shadow-[inset_0_0_0_1px_var(--line)] outline-none transition-colors hover:bg-raise-hover focus-visible:shadow-[inset_0_0_0_2px_var(--ink)]"
      />
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
    </span>
  );
}

const STATUS_TONE = { standard: "plain", trial: "sky", suspended: "bad" } as const;
export function StatusBadge({ status }: { status: UserStatus }) {
  return <Tag tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Tag>;
}
export function PlanBadge({ plan }: { plan: PlanId }) {
  return plan === "pro" ? <Tag tone="ink">Pro</Tag> : <span className="text-sm text-ink-2">ฟรี</span>;
}

/** a share of a whole as a thin bar (inside a table cell) */
export function ShareBar({ value, max, label }: { value: number; max: number; label: string }) {
  const w = max > 0 ? Math.max(value > 0 ? 2 : 0, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full min-w-16 rounded-full bg-n-100" role="img" aria-label={label}>
      <div className="h-2 rounded-full bg-(--viz-1)" style={{ width: `${w}%` }} />
    </div>
  );
}

export function ErrorLine({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-bad-tint px-4 py-3 text-sm text-bad">
      {error}
      {onRetry && (
        <Button type="button" variant="line" size="sm" onClick={onRetry} className="!bg-white">
          ลองอีกครั้ง
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-2xl bg-ink/5", className)} />;
}

/** one line saying what an admin changed */
export function describeAction(a: { action: string; detail: Record<string, unknown> }) {
  const d = a.detail;
  const t = Number(d.thb ?? 0);
  const paid = t ? `, ${t > 0 ? "รับเงิน" : "คืนเงิน"} ${baht(Math.abs(t))}` : "";
  if (a.action === "credits") {
    const n = Number(d.amount);
    return `${n > 0 ? "เพิ่ม" : "หัก"} ${Math.abs(n).toLocaleString("th-TH")} เครดิต (คงเหลือ ${Number(d.balance).toLocaleString("th-TH")})${paid}${d.note ? `, ${String(d.note)}` : ""}`;
  }
  if (a.action === "status") return `เปลี่ยนสถานะจาก ${STATUS_LABEL[d.from as UserStatus] ?? String(d.from)} เป็น ${STATUS_LABEL[d.to as UserStatus] ?? String(d.to)}`;
  if (a.action === "plan") {
    const to = PLAN_LABEL[d.to as PlanId] ?? String(d.to);
    const until = d.until ? ` ถึง ${new Date(String(d.until)).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })}` : d.to === "pro" ? " ไม่มีวันหมดอายุ" : "";
    return `เปลี่ยนแพ็กเกจจาก ${PLAN_LABEL[d.from as PlanId] ?? String(d.from)} เป็น ${to}${until}${paid}`;
  }
  const money = (v: unknown) => baht(Number(v ?? 0));
  const tail = (...xs: unknown[]) => xs.filter(Boolean).map((x) => `, ${String(x)}`).join("");
  if (a.action === "payment") {
    const ref = d.bankRef ?? d.transferRef;
    if (d.to === "paid") return `ยืนยันรับเงิน ${money(d.amountThb)}${tail(d.label, ref && `อ้างอิง ${String(ref)}`)}`;
    if (d.to === "refunded") return `โอนคืน ${money(d.refundedThb)}${tail(d.label, ref && `อ้างอิง ${String(ref)}`)}`;
    return `ไม่รับสลิป ${money(d.amountThb)}${tail(d.label, d.note)}`;
  }
  if (a.action === "payout") {
    if (d.to === "void") return `ยกเลิกยอดที่ต้องโอน ${money(d.netThb)}${tail(d.label, d.note)}`;
    const wht = Number(d.whtThb ?? 0);
    return `โอนให้ผู้รับ ${money(Number(d.netThb ?? 0) - wht)}${tail(d.label, wht > 0 && `หักภาษี ${baht(wht)}`, d.transferRef && `อ้างอิง ${String(d.transferRef)}`)}`;
  }
  if (a.action === "dispute") return `ตัดสินงานที่มีปัญหา ${d.outcome === "refund" ? "คืนเงินผู้จ้าง" : "ปล่อยเงินให้ครีเอเตอร์"}${tail(d.title, d.note)}`;
  if (a.action === "order") return `เปิดดูงานที่มีปัญหา${tail(d.title, d.order)}`;
  if (a.action === "report") {
    const what = REPORT_TARGETS[d.target as ReportTarget] ?? "เนื้อหา";
    return `ตอบรายงานเรื่อง${what} (${REPORT_REASONS[d.reason as ReportReason] ?? String(d.reason)}) ${REPORT_OUTCOMES[d.outcome as ReportOutcome] ?? String(d.outcome)}${tail(d.note)}`;
  }
  if (a.action === "takedown" || a.action === "restore" || a.action === "report_chat") {
    const what = REPORT_TARGETS[d.target as ReportTarget] ?? "เนื้อหา";
    const why = `จากรายงานเรื่อง${REPORT_REASONS[d.reason as ReportReason] ?? String(d.reason)}`;
    if (a.action === "report_chat") return `เปิดดูแชตรอบข้อความที่ถูกรายงาน ${why}${tail(d.title, d.order)}`;
    return `${a.action === "takedown" ? `นำ${what}ออก` : `เอา${what}กลับมาแสดง`} ${why}${tail(d.id)}`;
  }
  if (a.action === "royalty") return `แบ่งส่วนแบ่งเทมเพลตเดือน ${String(d.month)} ${money(d.poolThb)} ให้ ${Number(d.authors ?? 0)} คน`;
  return a.action;
}

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });

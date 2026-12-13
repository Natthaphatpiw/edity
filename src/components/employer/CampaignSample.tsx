import { Mark, SampleTag, type MarkKind } from "@/components/ui/Marks";
import { Note } from "@/components/ui/Note";
import { cn } from "@/lib/util/format";

/** an example of the campaign table, marked as one */
const ROWS: [name: string, state: string, mark: MarkKind][] = [
  ["ครีเอเตอร์ ก", "ส่งร่างแล้ว รอคุณตรวจ", "now"],
  ["ครีเอเตอร์ ข", "ได้รับสินค้าแล้ว กำลังถ่าย", "now"],
  ["ครีเอเตอร์ ค", "รอตอบรับคำชวน", "wait"],
  ["ครีเอเตอร์ ง", "โพสต์แล้ว งานจบ", "tick"],
];

/** what a brand sees while several creators work on one brief */
export function CampaignSample({ className }: { className?: string }) {
  return (
    <div className={cn("relative pt-16 sm:pl-10", className)}>
      <Note tone="sky" tilt={-1.8} className="absolute left-0 top-0 z-10 max-w-[240px]">
        สบู่สมุนไพร ผิวแพ้ง่าย รีวิวใช้จริง 7 วัน ห้ามพูดว่ารักษาสิว
      </Note>
      <div className="rounded-[16px] border border-line bg-white p-4 pt-10 shadow-object sm:p-5 sm:pt-12">
        <p className="flex items-center justify-between gap-3 text-[15px] font-semibold">
          แคมเปญสบู่สมุนไพร <SampleTag />
        </p>
        <ul className="mt-3 divide-y divide-line-2 text-[14.5px]">
          {ROWS.map(([name, state, mark]) => (
            <li key={name} className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 py-2.5 sm:grid-cols-[20px_7.5rem_minmax(0,1fr)]">
              <Mark kind={mark} className={mark === "tick" ? "text-good" : mark === "wait" ? "text-n-500" : undefined} />
              <span className="font-medium">{name}</span>
              <span className="text-ink-2 max-sm:col-start-2">{state}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

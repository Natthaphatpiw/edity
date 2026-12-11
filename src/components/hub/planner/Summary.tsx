"use client";

/**
 * The month in four answers. Each number is a button: pressing it lists exactly the rows
 * that add up to it, so no figure has to be taken on trust.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PlannerItem } from "@/lib/api/types";
import { baht, cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Mark, type MarkKind } from "@/components/ui/Marks";
import { amountOf, EntryRow, lateText, monthKey, monthLabel, shiftMonth, type Filter, type Summary } from "./shared";

const arrow = "grid h-9 w-9 place-items-center rounded-full text-ink-2 transition-colors hover:bg-n-100 hover:text-ink";

export function MonthSummary({ month, today, sum, filter, onFilter, onMonth }: { month: string; today: string; sum: Summary; filter: Filter | null; onFilter: (f: Filter | null) => void; onMonth: (m: string) => void }) {
  const current = month === monthKey(today);
  const name = monthLabel(month);
  const before = monthLabel(shiftMonth(month, -1)).split(" ")[0];
  const n = (f: Filter) => sum.lists[f].length;
  const cells: { key: Filter; label: string; value: string; unit?: string; sub: string; mark: MarkKind; tone?: string }[] = [
    { key: "paid", label: current ? "รายรับเดือนนี้" : `รายรับ ${name.split(" ")[0]}`, value: baht(sum.paid), sub: n("paid") ? `ได้รับแล้ว ${n("paid")} รายการ` : "ยังไม่มีที่ได้รับ", mark: "tick", tone: "text-good" },
    { key: "waiting", label: "รอรับเงิน", value: baht(sum.waiting), sub: n("waiting") ? `ยังไม่เข้า ${n("waiting")} รายการ` : "ไม่มีที่ค้างรับ", mark: "wait" },
    { key: "due", label: "งานที่ต้องส่งใน 7 วัน", value: String(n("due")), unit: "งาน", sub: "นับจากวันนี้", mark: "now" },
    { key: "late", label: "เลยกำหนด", value: String(n("late")), unit: "รายการ", sub: n("late") ? "งานที่ยังไม่โพสต์ หรือเงินที่ยังไม่เข้า" : "ไม่มีอะไรค้าง", mark: "strike", tone: n("late") ? "text-bad" : undefined },
  ];
  const diff = sum.before ? sum.paid - sum.before.paid : 0;

  return (
    <section aria-labelledby="month-h">
      <div className="flex items-center gap-1">
        <h2 id="month-h" className="mr-auto text-[1.25rem] font-bold leading-tight">
          {name}
        </h2>
        <button type="button" onClick={() => onMonth(shiftMonth(month, -1))} aria-label="เดือนก่อนหน้า" className={arrow}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <Button variant="line" size="sm" onClick={() => onMonth(monthKey(today))} aria-current={current ? "date" : undefined}>
          วันนี้
        </Button>
        <button type="button" onClick={() => onMonth(shiftMonth(month, 1))} aria-label="เดือนถัดไป" className={arrow}>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 overflow-hidden rounded-[16px] border border-line lg:grid-cols-4">
        {cells.map((c, i) => {
          const on = filter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(on ? null : c.key)}
              className={cn(
                "min-w-0 border-line-2 px-3.5 py-3 text-left transition-colors sm:px-4",
                i % 2 === 1 && "border-l",
                i >= 2 && "border-t lg:border-t-0",
                i === 2 && "lg:border-l",
                on ? "bg-lime-tint" : "hover:bg-n-50",
              )}
            >
              <span className="flex items-center gap-1.5 text-[13.5px] text-ink-2">
                <Mark kind={c.mark} className={cn("h-4 w-4", c.tone)} />
                <span className="truncate">{c.label}</span>
              </span>
              <span className={cn("tnum mt-1 block text-[1.45rem] font-bold leading-tight", c.key === "late" && c.tone)}>
                {c.value}
                {c.unit && <span className="ml-1 text-[14px] font-medium text-ink-2">{c.unit}</span>}
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-2">{on ? "กำลังดูรายการนี้ กดอีกครั้งเพื่อปิด" : c.sub}</span>
            </button>
          );
        })}
      </div>

      {sum.before && (
        <p className="mt-2.5 text-[14px] text-ink-2">
          {before}ได้รับ <span className="tnum font-medium text-ink">{baht(sum.before.paid)}</span> {current ? "เดือนนี้ได้รับแล้ว" : `${name.split(" ")[0]}ได้รับ`}{" "}
          <span className="tnum font-medium text-ink">{baht(sum.paid)}</span>
          {diff !== 0 && (
            <>
              {" "}
              {diff > 0 ? "มากกว่า" : "น้อยกว่า"} <span className="tnum">{baht(Math.abs(diff))}</span>
            </>
          )}
          {current && " (เดือนนี้ยังไม่จบ)"}
        </p>
      )}
      {sum.lists.nodate.length > 0 && (
        <p className="mt-1.5 text-[14px] text-ink-2">
          มี {sum.lists.nodate.length} รายการที่ใส่เงินไว้ <span className="tnum">{baht(sum.nodate)}</span> แต่ยังไม่ลงวัน จึงยังไม่นับในเดือนไหน{" "}
          <button type="button" aria-pressed={filter === "nodate"} onClick={() => onFilter(filter === "nodate" ? null : "nodate")} className="font-medium text-ink underline">
            {filter === "nodate" ? "ปิดรายการ" : "ดูรายการ"}
          </button>
        </p>
      )}
    </section>
  );
}

/** the rows behind one of the summary's numbers */
export function DrillList({ filter, sum, month, today, onOpen, onClear }: { filter: Filter; sum: Summary; month: string; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void; onClear: () => void }) {
  const list = sum.lists[filter];
  const name = monthLabel(month);
  const title: Record<Filter, string> = {
    paid: `ได้รับแล้วใน${name}`,
    waiting: `รอรับเงินของ${name}`,
    due: "งานที่ต้องส่งใน 7 วัน",
    late: "เลยกำหนด",
    nodate: "ใส่เงินไว้ แต่ยังไม่ลงวัน",
  };
  const empty: Record<Filter, string> = {
    paid: "เดือนนี้ยังไม่มีรายการที่ได้รับเงินแล้ว ใส่จำนวนเงินในงานจ้างหรือเพิ่มรายรับ แล้วเลือก “ได้รับแล้ว”",
    waiting: "ไม่มีเงินที่ค้างรับในเดือนนี้",
    due: "7 วันข้างหน้ายังไม่มีงานที่ต้องส่ง",
    late: "ไม่มีอะไรเลยกำหนด",
    nodate: "ไม่มีรายการแบบนี้แล้ว",
  };
  const money = filter === "paid" || filter === "waiting" || filter === "nodate";
  return (
    <section aria-labelledby="drill-h" aria-live="polite" className="rounded-[16px] border border-line p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id="drill-h" className="text-[1.1rem] font-bold leading-tight">
            {title[filter]}
          </h2>
          {list.length > 0 && (
            <p className="tnum mt-0.5 text-[14px] text-ink-2">
              {money && `รวม ${baht(list.reduce((s, e) => s + amountOf(e), 0))} จาก `}
              {list.length} รายการ
            </p>
          )}
        </div>
        <Button variant="line" size="sm" onClick={onClear}>
          กลับไปดูทั้งหมด
        </Button>
      </div>
      {list.length ? (
        <ul className="-mx-2 mt-3">
          {list.map((e) => {
            const late = filter === "late" || filter === "due" ? lateText(e, today) : null;
            return (
              <li key={e.key}>
                <EntryRow e={e} today={today} onOpen={onOpen} showDate extra={late && <span className="block text-[12.5px] text-bad">{late}</span>} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 max-w-[60ch] text-[14.5px] text-ink-2">{empty[filter]}</p>
      )}
    </section>
  );
}

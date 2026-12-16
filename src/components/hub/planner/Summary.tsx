"use client";

/**
 * The month in four answers. Each number is a button: pressing it lists exactly the rows
 * that add up to it, so no figure has to be taken on trust.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PlannerItem } from "@/lib/api/types";
import { baht, cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { amountOf, EntryRow, lateText, monthKey, monthLabel, shiftMonth, type Filter, type Summary } from "./shared";

const arrow = "grid size-11 shrink-0 place-items-center rounded-full bg-raise text-ink shadow-raise transition-colors hover:bg-raise-hover";

/** which month everything below is about, and the way to another one */
export function MonthBar({ month, today, onMonth }: { month: string; today: string; onMonth: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <h2 id="month-h" className="mr-auto text-2xl font-semibold sm:mr-3">
        {monthLabel(month)}
      </h2>
      <button type="button" onClick={() => onMonth(shiftMonth(month, -1))} aria-label="เดือนก่อนหน้า" className={arrow}>
        <ChevronLeft size={20} aria-hidden />
      </button>
      <Button variant="line" size="sm" className="!h-11" onClick={() => onMonth(monthKey(today))} aria-current={month === monthKey(today) ? "date" : undefined}>
        วันนี้
      </Button>
      <button type="button" onClick={() => onMonth(shiftMonth(month, 1))} aria-label="เดือนถัดไป" className={arrow}>
        <ChevronRight size={20} aria-hidden />
      </button>
    </div>
  );
}

export function MonthSummary({ month, today, sum, filter, onFilter }: { month: string; today: string; sum: Summary; filter: Filter | null; onFilter: (f: Filter | null) => void }) {
  const current = month === monthKey(today);
  const name = monthLabel(month);
  const before = monthLabel(shiftMonth(month, -1)).split(" ")[0];
  const n = (f: Filter) => sum.lists[f].length;
  const cells: { key: Filter; label: string; value: string; unit?: string; sub: string }[] = [
    { key: "paid", label: current ? "รายรับเดือนนี้" : `รายรับ ${name.split(" ")[0]}`, value: baht(sum.paid), sub: n("paid") ? `ได้รับแล้ว ${n("paid")} รายการ` : "ยังไม่มีที่ได้รับ" },
    { key: "waiting", label: "รอรับเงิน", value: baht(sum.waiting), sub: n("waiting") ? `ยังไม่เข้า ${n("waiting")} รายการ` : "ไม่มีที่ค้างรับ" },
    { key: "due", label: "งานที่ต้องส่งใน 7 วัน", value: String(n("due")), unit: "งาน", sub: "นับจากวันนี้" },
    { key: "late", label: "เลยกำหนด", value: String(n("late")), unit: "รายการ", sub: n("late") ? "งานที่ยังไม่โพสต์ หรือเงินที่ยังไม่เข้า" : "ไม่มีอะไรค้าง" },
  ];
  const diff = sum.before ? sum.paid - sum.before.paid : 0;
  const nodate = sum.lists.nodate.length;

  return (
    <Card aria-labelledby="month-h" className="!p-0">
      <div className="grid grid-cols-2 @3xl:grid-cols-4">
        {cells.map((c, i) => {
          const on = filter === c.key;
          return (
            <div key={c.key} className={cn("min-w-0 border-line-2 p-1.5", i % 2 === 1 && "border-l", i >= 2 && "border-t @3xl:border-t-0", i === 2 && "@3xl:border-l")}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onFilter(on ? null : c.key)}
                className={cn("flex h-full w-full flex-col rounded-[1.25rem] px-3 py-3 text-left transition-colors sm:px-4", on ? "bg-n-100 shadow-[inset_0_0_0_2px_var(--ink)]" : "hover:bg-n-100")}
              >
                <span className="block text-sm text-ink-2">{c.label}</span>
                <span className={cn("tnum mt-0.5 block text-2xl font-semibold", c.key === "late" && n("late") > 0 && "text-bad")}>
                  {c.value}
                  {c.unit && <span className="ml-1.5 text-sm font-medium text-ink-2">{c.unit}</span>}
                </span>
                <span className="mt-0.5 block text-sm text-ink-2">{on ? "กำลังดูรายการนี้ กดอีกครั้งเพื่อปิด" : c.sub}</span>
              </button>
            </div>
          );
        })}
      </div>

      {(sum.before || nodate > 0) && (
        <div className="grid gap-1 border-t border-line-2 px-4.5 py-3 text-sm text-ink-2 sm:px-5.5">
          {sum.before && (
            <p>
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
          {nodate > 0 && (
            <p>
              มี {nodate} รายการที่ใส่เงินไว้ <span className="tnum">{baht(sum.nodate)}</span> แต่ยังไม่ลงวัน จึงยังไม่นับในเดือนไหน{" "}
              <button type="button" aria-pressed={filter === "nodate"} onClick={() => onFilter(filter === "nodate" ? null : "nodate")} className="-my-2 min-h-9 font-medium text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
                {filter === "nodate" ? "ปิดรายการ" : "ดูรายการ"}
              </button>
            </p>
          )}
        </div>
      )}
    </Card>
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
    <Card aria-labelledby="drill-h" aria-live="polite">
      <CardHead
        id="drill-h"
        title={title[filter]}
        sub={
          list.length > 0 && (
            <span className="tnum">
              {money && `รวม ${baht(list.reduce((s, e) => s + amountOf(e), 0))} จาก `}
              {list.length} รายการ
            </span>
          )
        }
        action={
          <Button variant="line" size="sm" onClick={onClear}>
            กลับไปดูทั้งหมด
          </Button>
        }
      />
      {list.length ? (
        <ul className="-mx-2 mt-3 divide-y divide-line-2">
          {list.map((e) => {
            const late = filter === "late" || filter === "due" ? lateText(e, today) : null;
            return (
              <li key={e.key} className="py-1">
                <EntryRow e={e} today={today} onOpen={onOpen} showDate extra={late && <span className="block text-sm text-bad">{late}</span>} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 max-w-[60ch] text-ink-2">{empty[filter]}</p>
      )}
    </Card>
  );
}

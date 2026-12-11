"use client";

/** What needs attention: everything already late, then the next 14 days, day by day. */
import type { PlannerItem, PlannerOrder } from "@/lib/api/types";
import { Mark } from "@/components/ui/Marks";
import { addDays, dayHeading, dayLabel, entriesByDay, entryOfItem, entryOfOrder, EntryRow, isDone, isLate, lateText, orderLate, orderOpen, type Entry } from "./shared";

export function Upcoming({ items, orders, today, onOpen }: { items: PlannerItem[]; orders: PlannerOrder[]; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void }) {
  const late: Entry[] = [...items.filter((i) => isLate(i, today)).map(entryOfItem), ...orders.filter((o) => orderLate(o, today)).map(entryOfOrder)].sort((a, b) => a.date!.localeCompare(b.date!));
  const end = addDays(today, 13);
  const ahead = entriesByDay(
    items.filter((i) => i.date && i.date >= today && i.date <= end && !isDone(i)),
    orders.filter((o) => o.date >= today && o.date <= end && orderOpen(o)),
  );
  const days = [...ahead.keys()].sort();

  return (
    <section aria-labelledby="up-h">
      <h2 id="up-h" className="text-[1.25rem] font-bold leading-tight">
        ที่จะถึง
      </h2>
      <p className="mt-1 text-[14px] text-ink-2">ที่เลยกำหนดมาแล้ว และ 14 วันข้างหน้า</p>

      {late.length === 0 && days.length === 0 ? (
        <p className="mt-4 text-[14.5px] text-ink-2">14 วันข้างหน้ายังไม่มีอะไรลงไว้ และไม่มีอะไรเลยกำหนด</p>
      ) : (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1 sm:grid-cols-[132px_minmax(0,1fr)]">
          {late.length > 0 && (
            <>
              <h3 className="flex items-center gap-1.5 self-start pt-2 text-[14px] font-semibold text-bad sm:pt-2.5">
                <Mark kind="strike" className="h-4 w-4" />
                เลยกำหนด <span className="tnum font-normal">{late.length}</span>
              </h3>
              <ul className="-mx-2 border-line-2 pb-2 sm:mx-0 sm:border-b">
                {late.map((e) => (
                  <li key={e.key}>
                    <EntryRow e={e} today={today} onOpen={onOpen} showDate extra={<span className="block text-[12.5px] text-bad">{lateText(e, today)}</span>} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {days.map((d) => (
            <div key={d} className="contents">
              <h3 className="pt-2 text-[14px] font-semibold sm:pt-2.5">
                {dayHeading(d, today)}
                {d <= addDays(today, 1) && <span className="tnum ml-1.5 font-normal text-ink-2">{dayLabel(d, today)}</span>}
              </h3>
              <ul className="-mx-2 border-line-2 pb-2 last:border-b-0 sm:mx-0 sm:border-b">
                {ahead.get(d)!.map((e) => (
                  <li key={e.key}>
                    <EntryRow e={e} today={today} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

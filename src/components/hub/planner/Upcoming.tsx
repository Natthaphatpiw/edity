"use client";

/** What needs attention: everything already late, then the next 14 days, day by day. */
import type { PlannerItem, PlannerOrder } from "@/lib/api/types";
import { Card, CardHead, Tag } from "@/components/ui/Card";
import { addDays, dayHeading, dayLabel, entriesByDay, entryOfItem, entryOfOrder, EntryRow, isDone, isLate, lateText, orderLate, orderOpen, type Entry } from "./shared";

export function Upcoming({ items, orders, today, onOpen }: { items: PlannerItem[]; orders: PlannerOrder[]; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void }) {
  const late: Entry[] = [...items.filter((i) => isLate(i, today)).map(entryOfItem), ...orders.filter((o) => orderLate(o, today)).map(entryOfOrder)].sort((a, b) => a.date!.localeCompare(b.date!));
  const end = addDays(today, 13);
  const ahead = entriesByDay(
    items.filter((i) => i.date && i.date >= today && i.date <= end && !isDone(i)),
    orders.filter((o) => o.date >= today && o.date <= end && orderOpen(o)),
  );
  const days = [...ahead.keys()].sort();
  // beside the calendar a day's heading sits over its rows; with the page's whole width it stands at their left
  const group = "grid grid-cols-[minmax(0,1fr)] gap-x-6 py-3 last:pb-0 @2xl:grid-cols-[9rem_minmax(0,1fr)]";

  return (
    <Card aria-labelledby="up-h">
      <CardHead id="up-h" title="ที่จะถึง" sub="ที่เลยกำหนดมาแล้ว และ 14 วันข้างหน้า" />
      {late.length === 0 && days.length === 0 ? (
        <p className="mt-4 text-sm text-ink-2">14 วันข้างหน้ายังไม่มีอะไรลงไว้ และไม่มีอะไรเลยกำหนด</p>
      ) : (
        <div className="@container mt-2">
          <div className="divide-y divide-line-2">
            {late.length > 0 && (
              <div className={group}>
                <h3 className="flex items-center gap-2 self-start font-medium text-bad @2xl:pt-3">
                  เลยกำหนด <Tag tone="alert" className="tnum !min-h-5.5 !px-2">{late.length}</Tag>
                </h3>
                <ul className="-mx-2">
                  {late.map((e) => (
                    <li key={e.key}>
                      <EntryRow e={e} today={today} onOpen={onOpen} showDate extra={<span className="block text-sm text-bad">{lateText(e, today)}</span>} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {days.map((d) => (
              <div key={d} className={group}>
                <h3 className="font-medium @2xl:pt-3">
                  {dayHeading(d, today)}
                  {d <= addDays(today, 1) && <span className="tnum ml-1.5 font-normal text-ink-2">{dayLabel(d, today)}</span>}
                </h3>
                <ul className="-mx-2">
                  {ahead.get(d)!.map((e) => (
                    <li key={e.key}>
                      <EntryRow e={e} today={today} onOpen={onOpen} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

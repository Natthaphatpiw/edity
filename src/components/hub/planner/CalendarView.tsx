"use client";

/**
 * The month as a grid (Sunday first) on a wide screen, and as a week strip with one day's list
 * on a phone. Items with no day wait in a tray under it. Dragging is a shortcut: the date field
 * in an item's sheet does the same move.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, ShoppingBag } from "lucide-react";
import type { PlannerItem, PlannerOrder } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { addDays, byDate, dayLabel, dayLong, dayOf, entriesByDay, EntryRow, isDone, isTemp, monthGrid, monthKey, press, stateOf, useDrag, weekOf, WEEKDAYS, type Entry } from "./shared";

const TRAY = "tray";
const SHOWN = 3;

type Open = (it: PlannerItem, opener: HTMLElement) => void;

/** one entry as a single short line inside a day */
function Line({ e, today, onOpen, drag }: { e: Entry; today: string; onOpen: Open; drag: ReturnType<typeof useDrag> }) {
  const st = stateOf(e, today);
  const line = "flex w-full min-w-0 items-center gap-1 rounded-[6px] px-1 py-[3px] text-left text-[12.5px] leading-tight transition-colors hover:bg-n-100";
  if (e.order)
    return (
      <Link href={`/orders/${e.order.id}`} title={`ออเดอร์ Edity: ${e.order.title} (${st.label})`} className={line}>
        <ShoppingBag className="h-[13px] w-[13px] shrink-0 text-ink-2" aria-hidden />
        <span className="truncate">{e.order.title}</span>
        <span className="sr-only">ออเดอร์ Edity {st.label}</span>
      </Link>
    );
  const it = e.item!;
  const temp = isTemp(it);
  return (
    <div
      data-item={it.id}
      title={`${it.title} (${st.label})`}
      aria-disabled={temp || undefined}
      {...(temp ? {} : press((el) => onOpen(it, el)))}
      {...(temp ? {} : drag.source(it.id))}
      className={cn(line, temp ? "opacity-60" : "cursor-grab active:cursor-grabbing", drag.dragId === it.id && "opacity-40", isDone(it) && "text-ink-2")}
    >
      <Mark kind={st.mark} className={cn("h-[13px] w-[13px]", st.tone)} />
      <span className="truncate">
        {it.time && <span className="tnum text-ink-2">{it.time} </span>}
        {it.title}
      </span>
      <span className="sr-only">{st.label}</span>
    </div>
  );
}

export function CalendarView({
  month,
  day,
  today,
  items,
  orders,
  onDay,
  onOpen,
  onAdd,
  onMove,
}: {
  month: string;
  /** the day the phone layout shows */
  day: string;
  today: string;
  items: PlannerItem[];
  orders: PlannerOrder[];
  onDay: (d: string) => void;
  onOpen: Open;
  onAdd: (date: string, opener: HTMLElement) => void;
  /** a new day for an item, or null to take its day away */
  onMove: (id: string, date: string | null) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const byDay = useMemo(() => entriesByDay(items, orders), [items, orders]);
  const loose = useMemo(() => items.filter((i) => !i.date).sort(byDate), [items]);
  const drag = useDrag((id, place) => {
    const it = items.find((x) => x.id === id);
    const date = place === TRAY ? null : place;
    if (it && (it.date ?? null) !== date) onMove(id, date);
  });
  const weeks = monthGrid(month);
  const week = weekOf(day);
  const dayEntries = byDay.get(day) ?? [];

  return (
    <div>
      {/* wide screens: the month */}
      <div className="hidden overflow-hidden rounded-[14px] border border-line md:block">
        <div className="grid grid-cols-7 border-b border-line bg-n-50 text-[12.5px] text-ink-2">
          {WEEKDAYS.map((w) => (
            <div key={w} className="px-2 py-1.5">
              {w}
            </div>
          ))}
        </div>
        {weeks.map((wk) => (
          <div key={wk[0]} className="grid grid-cols-7 border-t border-line-2 first:border-t-0">
            {wk.map((d, i) => {
              const list = byDay.get(d) ?? [];
              const open = expanded === d;
              const shown = open ? list : list.slice(0, SHOWN);
              const outside = monthKey(d) !== month;
              const isToday = d === today;
              return (
                <div
                  key={d}
                  {...drag.target(d)}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) onAdd(d, e.currentTarget.querySelector<HTMLElement>("button") ?? e.currentTarget);
                  }}
                  className={cn("group/day min-h-[112px] min-w-0 cursor-pointer p-1 transition-colors", i > 0 && "border-l border-line-2", outside && "bg-n-50", drag.over === d && "bg-sky-tint")}
                >
                  <button
                    type="button"
                    onClick={(e) => onAdd(d, e.currentTarget)}
                    aria-label={`เพิ่มรายการวันที่ ${dayLabel(d, today)}${isToday ? " (วันนี้)" : ""}`}
                    aria-current={isToday ? "date" : undefined}
                    className="flex h-7 w-full items-center gap-1.5 rounded-[6px] px-0.5 text-left"
                  >
                    <span className={cn("tnum grid h-6 min-w-6 place-items-center rounded-full px-1 text-[13px]", isToday ? "bg-lime font-bold text-ink" : outside ? "text-muted" : "font-medium text-ink")}>{dayOf(d).getDate()}</span>
                    {isToday && <span className="text-[12px] font-semibold text-lime-ink">วันนี้</span>}
                    <Plus className="ml-auto h-4 w-4 text-ink-2 opacity-0 transition-opacity group-hover/day:opacity-100 group-focus-within/day:opacity-100" aria-hidden />
                  </button>
                  {shown.map((e) => (
                    <Line key={e.key} e={e} today={today} onOpen={onOpen} drag={drag} />
                  ))}
                  {list.length > SHOWN && (
                    <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : d)} className="tnum mt-0.5 rounded-[6px] px-1 py-[3px] text-[12.5px] text-ink-2 hover:bg-n-100 hover:text-ink">
                      {open ? "ย่อ" : `+${list.length - SHOWN} รายการ`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* phones: a week, then the chosen day */}
      <div className="md:hidden">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onDay(addDays(day, -7))} aria-label="สัปดาห์ก่อนหน้า" className="grid h-11 w-8 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-n-100">
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="grid min-w-0 flex-1 grid-cols-7">
            {week.map((d) => {
              const n = byDay.get(d)?.length ?? 0;
              const on = d === day;
              const isToday = d === today;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onDay(d)}
                  aria-pressed={on}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={`${dayLong(d, today)}${isToday ? " วันนี้" : ""} ${n ? `${n} รายการ` : "ไม่มีรายการ"}`}
                  className="flex flex-col items-center gap-0.5 rounded-[10px] py-1"
                >
                  <span className="text-[11.5px] text-ink-2">{WEEKDAYS[dayOf(d).getDay()]}</span>
                  <span className={cn("tnum grid h-8 w-8 place-items-center rounded-full text-[14.5px]", on ? "bg-ink font-bold text-white" : isToday ? "bg-lime font-bold text-ink" : "text-ink", on && isToday && "ring-[3px] ring-lime")}>{dayOf(d).getDate()}</span>
                  <span className="tnum h-4 text-[11.5px] leading-4 text-ink-2">{n || ""}</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => onDay(addDays(day, 7))} aria-label="สัปดาห์ถัดไป" className="grid h-11 w-8 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-n-100">
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="mt-3 border-t border-line-2 pt-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-semibold">
              {dayLong(day, today)}
              {day === today && <span className="ml-1.5 text-[13px] font-semibold text-lime-ink">วันนี้</span>}
            </h3>
            <Button variant="line" size="sm" aria-label={`เพิ่มรายการ${dayLong(day, today)}`} onClick={(e) => onAdd(day, e.currentTarget)}>
              <Plus className="h-4 w-4" aria-hidden />
              เพิ่ม
            </Button>
          </div>
          {dayEntries.length ? (
            <ul className="-mx-2 mt-1.5">
              {dayEntries.map((e) => (
                <li key={e.key}>
                  <EntryRow e={e} today={today} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[14px] text-ink-2">ยังไม่มีรายการ</p>
          )}
        </div>
      </div>

      {/* no day yet */}
      <section {...drag.target(TRAY)} aria-labelledby="tray-h" className={cn("mt-5 rounded-[14px] border border-dashed border-n-300 px-3.5 py-3 transition-colors", drag.over === TRAY && "border-sky-deep bg-sky-tint")}>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 id="tray-h" className="text-[14.5px] font-semibold">
            ยังไม่ลงวัน <span className="tnum font-normal text-ink-2">{loose.length}</span>
          </h3>
          <p className="text-[13px] text-ink-2">
            <span className="hidden md:inline">ลากไปวางในวันที่ต้องการ หรือ</span>เปิดรายการแล้วใส่วันที่
          </p>
        </div>
        {loose.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {loose.map((it) => {
              const st = stateOf({ key: it.id, item: it }, today);
              const temp = isTemp(it);
              return (
                <li key={it.id} className="min-w-0 max-w-full">
                  <div
                    data-item={it.id}
                    aria-disabled={temp || undefined}
                    {...(temp ? {} : press((el) => onOpen(it, el)))}
                    {...(temp ? {} : drag.source(it.id))}
                    className={cn(
                      "flex min-h-9 max-w-full items-center gap-1.5 rounded-[10px] border border-line bg-white px-2.5 py-1 text-[13.5px] transition-colors hover:border-n-400",
                      temp ? "opacity-60" : "cursor-grab active:cursor-grabbing",
                      drag.dragId === it.id && "opacity-40",
                    )}
                  >
                    <Mark kind={st.mark} className={cn("h-[15px] w-[15px]", st.tone)} />
                    <span className="truncate">{it.title}</span>
                    <span className="shrink-0 text-[12.5px] text-ink-2">{temp ? "กำลังเพิ่ม…" : st.label}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-1.5 text-[13.5px] text-ink-2">ไอเดียที่ยังไม่รู้ว่าจะทำวันไหน จะมารออยู่ตรงนี้</p>
        )}
      </section>
    </div>
  );
}

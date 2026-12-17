"use client";

/**
 * The month as a grid (Sunday first). On a wide screen every day shows its entries; on a phone the
 * month is compact, a dot per entry, with the picked day's list under it. Items with no day wait in
 * a tray below. Dragging is a shortcut: the date field in an item's sheet does the same move.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { PlannerItem, PlannerOrder } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Mark } from "@/components/ui/Marks";
import { byDate, dayLong, dayOf, entriesByDay, entryDone, entryLate, EntryRow, isTemp, KIND_LOOK, kindOf, monthGrid, monthKey, press, stateOf, useDrag, WEEKDAYS, type Entry, type EntryKind } from "./shared";

const TRAY = "tray";
const SHOWN = 3;

type Open = (it: PlannerItem, opener: HTMLElement) => void;

/** one entry as a small pill inside a day: its kind by icon and tint, a tick once nothing is left to do */
function Line({ e, today, onOpen, drag }: { e: Entry; today: string; onOpen: Open; drag: ReturnType<typeof useDrag> }) {
  const st = stateOf(e, today);
  const look = KIND_LOOK[kindOf(e)];
  const done = entryDone(e);
  const late = entryLate(e, today);
  const pill = cn(
    "block w-full min-w-0 rounded-md px-1.5 py-1 text-left text-xs transition-[filter,opacity] hover:brightness-[0.96]",
    late ? "bg-bad-tint text-bad" : done ? "bg-n-200/60 text-ink-2" : cn(look.tint, "text-ink"),
  );
  const body = (title: string, time?: string) => (
    <span className="line-clamp-2">
      {done ? <Mark kind="tick" className="mr-1 inline-block !size-3.5 align-[-3px] text-good" /> : <Duo name={look.icon} size={13} className="mr-1 inline-block align-[-2px]" />}
      {time && <span className="tnum font-medium">{time} </span>}
      {title}
    </span>
  );
  if (e.order)
    return (
      <Link href={`/orders/${e.order.id}`} title={`ออเดอร์ Edity: ${e.order.title} (${st.label})`} className={pill}>
        {body(e.order.title)}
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
      className={cn(pill, temp ? "opacity-60" : "cursor-grab active:cursor-grabbing", drag.dragId === it.id && "opacity-40")}
    >
      {body(it.title, it.time)}
      <span className="sr-only">{st.label}</span>
    </div>
  );
}

/** what the icons and tints stand for */
function Key() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-ink-2" aria-label="สัญลักษณ์ในปฏิทิน">
      {(Object.keys(KIND_LOOK) as EntryKind[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("size-2 rounded-full md:hidden", KIND_LOOK[k].dot)} />
          <span aria-hidden className={cn("hidden size-5.5 place-items-center rounded-md md:grid", KIND_LOOK[k].tint)}>
            <Duo name={KIND_LOOK[k].icon} size={13} />
          </span>
          {KIND_LOOK[k].label}
        </li>
      ))}
    </ul>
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
  /** the day whose list a phone shows */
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
  const dayEntries = byDay.get(day) ?? [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
      <Card aria-labelledby="month-h" className="max-sm:!px-2.5">
        <div className="grid grid-cols-7 gap-1.5 text-center text-sm text-ink-2">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        {/* wide screens: every day with what is on it */}
        <div className="mt-2 hidden gap-1.5 md:grid">
          {weeks.map((wk) => (
            <div key={wk[0]} className="grid grid-cols-7 gap-1.5">
              {wk.map((d) => {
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
                    className={cn(
                      "group/day flex min-h-26 min-w-0 cursor-pointer flex-col gap-1 rounded-xl p-1.5 transition-colors",
                      drag.over === d ? "bg-sky-2" : outside ? "hover:bg-n-50" : "bg-n-100 hover:bg-n-200/60",
                    )}
                  >
                    <button
                      type="button"
                      onClick={(e) => onAdd(d, e.currentTarget)}
                      aria-label={`${dayOf(d).getDate()}${isToday ? " วันนี้" : ""} เพิ่มรายการ ${dayLong(d, today)}`}
                      aria-current={isToday ? "date" : undefined}
                      className="flex h-7 w-full items-center gap-1.5 rounded-md text-left"
                    >
                      <span className={cn("tnum grid h-7 min-w-7 place-items-center rounded-full px-1 text-[0.9375rem]", isToday ? "bg-ink font-medium text-white" : outside ? "text-muted" : "text-ink")}>{dayOf(d).getDate()}</span>
                      {/* the space keeps "17 วันนี้" two words for voice control, as in the label */}
                      {isToday && <span className="text-xs font-medium"> วันนี้</span>}
                      <Plus size={15} className="ml-auto mr-1 text-ink-2 opacity-0 transition-opacity group-hover/day:opacity-100 group-focus-within/day:opacity-100" aria-hidden />
                    </button>
                    {shown.map((e) => (
                      <Line key={e.key} e={e} today={today} onOpen={onOpen} drag={drag} />
                    ))}
                    {list.length > SHOWN && (
                      <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : d)} className="tnum rounded-md px-1.5 py-1 text-left text-xs font-medium text-sky-deep hover:text-ink pointer-coarse:min-h-9">
                        {open ? "ย่อ" : `+${list.length - SHOWN} รายการ`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* phones: the whole month small, a dot for each entry (three at most) */}
        <div className="mt-1 md:hidden">
          {weeks.map((wk) => (
            <div key={wk[0]} className="grid grid-cols-7">
              {wk.map((d) => {
                const list = byDay.get(d) ?? [];
                const on = d === day;
                const isToday = d === today;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDay(d)}
                    aria-pressed={on}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={`${dayLong(d, today)}${isToday ? " วันนี้" : ""} ${list.length ? `${list.length} รายการ` : "ไม่มีรายการ"}`}
                    className={cn("flex h-13 flex-col items-center gap-1 rounded-xl pt-1.5 transition-colors", on && "shadow-[inset_0_0_0_1.5px_var(--ink)]")}
                  >
                    <span className={cn("tnum grid size-7 place-items-center rounded-full", isToday ? "bg-ink font-medium text-white" : monthKey(d) !== month ? "text-muted" : "text-ink")}>{dayOf(d).getDate()}</span>
                    <span aria-hidden className="flex h-1.5 gap-[3px]">
                      {list.slice(0, 3).map((e) => (
                        <span key={e.key} className={cn("size-1.5 rounded-full", entryLate(e, today) ? "bg-alert" : KIND_LOOK[kindOf(e)].dot)} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="mt-3.5 max-sm:px-2">
          <Key />
        </div>
      </Card>

      <Card aria-labelledby="day-h" className="md:hidden">
        <CardHead
          id="day-h"
          title={dayLong(day, today)}
          sub={day === today ? "วันนี้" : undefined}
          action={
            <Button variant="line" size="sm" aria-label={`เพิ่ม รายการ${dayLong(day, today)}`} onClick={(e) => onAdd(day, e.currentTarget)}>
              <Plus size={16} aria-hidden />
              เพิ่ม
            </Button>
          }
        />
        {dayEntries.length ? (
          <ul className="-mx-2 mt-2">
            {dayEntries.map((e) => (
              <li key={e.key}>
                <EntryRow e={e} today={today} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-2">ยังไม่มีรายการ</p>
        )}
      </Card>

      {/* no day yet: while something is dragged the card shows it can be dropped here */}
      <section {...drag.target(TRAY)} aria-labelledby="tray-h" className={cn("card outline-2 -outline-offset-8 transition-[outline-color]", drag.dragId ? "outline-dashed" : "outline-transparent", drag.over === TRAY ? "outline-ink" : "outline-n-300")}>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h3 id="tray-h" className="font-medium">
            ยังไม่ลงวัน <span className="tnum font-normal text-ink-2">{loose.length}</span>
          </h3>
          <p className="text-sm text-ink-2">
            <span className="hidden md:inline">ลากไปวางในวันที่ต้องการ หรือ</span>เปิดรายการแล้วใส่วันที่
          </p>
        </div>
        {loose.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {loose.map((it) => {
              const e: Entry = { key: it.id, item: it };
              const st = stateOf(e, today);
              const temp = isTemp(it);
              return (
                <li key={it.id} className="min-w-0 max-w-full">
                  <div
                    data-item={it.id}
                    aria-disabled={temp || undefined}
                    {...(temp ? {} : press((el) => onOpen(it, el)))}
                    {...(temp ? {} : drag.source(it.id))}
                    className={cn(
                      "flex min-h-11 max-w-full items-center gap-2 rounded-full bg-raise pl-3.5 pr-4 text-sm transition-colors hover:bg-raise-hover",
                      temp ? "opacity-60" : "cursor-grab active:cursor-grabbing",
                      drag.dragId === it.id && "opacity-40",
                    )}
                  >
                    <Duo name={KIND_LOOK[it.kind].icon} size={17} />
                    <span className="truncate font-medium">{it.title}</span>
                    <span className="shrink-0 text-ink-2">{temp ? "กำลังเพิ่ม…" : st.label}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-1.5 text-sm text-ink-2">ไอเดียที่ยังไม่รู้ว่าจะทำวันไหน จะมารออยู่ตรงนี้</p>
        )}
      </section>
    </div>
  );
}

"use client";

/**
 * The same items as a pipeline: one column per step of making a clip. A card moves by dragging,
 * or by the select on it (the way that works with touch and a keyboard). Income has no steps,
 * so it is not on the board.
 */
import type { ReactNode } from "react";
import { PLANNER_STATUS, type PlannerItem, type PlannerStatus } from "@/lib/api/types";
import { PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { byDate, dayLabel, hasMoney, isTemp, lateWork, MiniSelect, Platforms, press, STATUS_OPTIONS, useDrag } from "./shared";

/** the row of columns; it scrolls sideways where they do not all fit */
export function Lanes({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 pt-0.5 sm:-mx-6 sm:scroll-px-6 sm:px-6", className)}>{children}</div>;
}

/** one column: its step, how many are in it, and the cards on a quiet panel */
export function Lane({ head, over, empty, label, drop, children, className }: { head: ReactNode; over: boolean; empty: ReactNode; label: string; drop: object; children: ReactNode; className?: string }) {
  return (
    <section aria-label={label} {...drop} className={cn("flex shrink-0 snap-start flex-col rounded-3xl border-[1.5px] p-2.5 transition-colors", over ? "border-ink bg-note-sky" : "border-white bg-n-50 shadow-note", className)}>
      {head}
      <ul className="mt-2.5 grid min-h-24 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-2">
        {children}
        {empty && <li className="px-2 py-1 text-sm text-muted">{empty}</li>}
      </ul>
    </section>
  );
}

/** a card on the board; the whole of it opens the item, the select on it stays a control of its own */
export const laneCard = "card relative !rounded-[1.25rem] !p-3.5 transition-[translate,opacity] hover:-translate-y-0.5 motion-reduce:hover:translate-y-0";
export const laneTitle = "cursor-pointer rounded-md font-medium after:absolute after:inset-0 after:rounded-[1.25rem]";

export function BoardView({ items, today, onOpen, onStatus }: { items: PlannerItem[]; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void; onStatus: (id: string, status: PlannerStatus) => void }) {
  const drag = useDrag((id, place) => {
    const it = items.find((x) => x.id === id);
    if (it && it.status !== place) onStatus(id, place as PlannerStatus);
  });
  const work = items.filter((i) => i.kind !== "income").sort(byDate);

  return (
    <Lanes className="@6xl:mx-0 @6xl:snap-none @6xl:px-0">
      {STATUS_OPTIONS.map(([key, label]) => {
        const list = work.filter((i) => i.status === key);
        return (
          <Lane
            key={key}
            label={`${label} ${list.length} รายการ`}
            drop={drag.target(key)}
            over={drag.over === key}
            empty={list.length === 0 && (drag.dragId ? "วางที่นี่" : `ยังไม่มีใน “${PLANNER_STATUS[key]}”`)}
            className="w-[76vw] max-w-[272px] sm:w-[240px] @6xl:w-auto @6xl:min-w-0 @6xl:max-w-none @6xl:flex-1"
            head={
              <h3 className="flex items-baseline justify-between gap-2 px-2 pt-1 font-semibold">
                {label}
                <span className="tnum font-normal text-ink-2">{list.length}</span>
              </h3>
            }
          >
            {list.map((it) => {
              const temp = isTemp(it);
              const late = lateWork(it, today);
              const done = it.checklist.filter((c) => c.done).length;
              return (
                <li key={it.id} {...(temp ? {} : drag.source(it.id))} className={cn(laneCard, temp ? "opacity-60" : "cursor-grab active:cursor-grabbing", drag.dragId === it.id && "opacity-40")}>
                  <div data-item={it.id} aria-disabled={temp || undefined} {...(temp ? {} : press((el) => onOpen(it, el)))} className={cn(laneTitle, "line-clamp-3 text-[0.9375rem]")}>
                    {it.title}
                  </div>
                  <div className="mt-0.5 text-sm text-ink-2">
                    {(it.kind === "job" || it.brand) && <p>{[it.kind === "job" && PLANNER_KIND.job, it.brand].filter(Boolean).join(" ")}</p>}
                    <p>
                      {it.date ? (
                        <span className={cn("tnum", late && "text-bad")}>
                          {dayLabel(it.date, today)}
                          {it.time && ` ${it.time}`}
                          {late && " เลยกำหนด"}
                        </span>
                      ) : (
                        "ยังไม่ลงวัน"
                      )}
                    </p>
                    {it.checklist.length > 0 && <p className="tnum">{`ทำแล้ว ${done}/${it.checklist.length}`}</p>}
                  </div>
                  {hasMoney(it) && (
                    <p className="mt-1.5 text-sm">
                      <span className="tnum font-semibold">{baht(it.amount)}</span> <span className={it.pay === "paid" ? "text-good" : "text-ink-2"}>{PAY_STATUS[it.pay]}</span>
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    {temp ? <span className="text-sm text-ink-2">กำลังเพิ่ม…</span> : <MiniSelect label={`ย้าย “${it.title}” ไปขั้น`} value={it.status} onChange={(v) => onStatus(it.id, v)} options={STATUS_OPTIONS} className="relative z-10 min-w-0" />}
                    <Platforms list={it.platforms} size={15} />
                  </div>
                </li>
              );
            })}
          </Lane>
        );
      })}
    </Lanes>
  );
}

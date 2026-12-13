"use client";

/**
 * The same items as a pipeline: one column per step of making a clip. A card moves by dragging,
 * or by the select on it (the way that works with touch and a keyboard). Income has no steps,
 * so it is not on the board.
 */
import { PLANNER_STATUS, type PlannerItem, type PlannerStatus } from "@/lib/api/types";
import { PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { byDate, dayLabel, hasMoney, isTemp, lateWork, MiniSelect, Platforms, press, STATUS_OPTIONS, useDrag } from "./shared";

export function BoardView({ items, today, onOpen, onStatus }: { items: PlannerItem[]; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void; onStatus: (id: string, status: PlannerStatus) => void }) {
  const drag = useDrag((id, place) => {
    const it = items.find((x) => x.id === id);
    if (it && it.status !== place) onStatus(id, place as PlannerStatus);
  });
  const work = items.filter((i) => i.kind !== "income").sort(byDate);

  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-3 sm:-mx-8 sm:scroll-px-8 sm:px-8 xl:mx-0 xl:snap-none xl:px-0">
      {STATUS_OPTIONS.map(([key, label]) => {
        const list = work.filter((i) => i.status === key);
        return (
          <section key={key} aria-label={`${label} ${list.length} รายการ`} {...drag.target(key)} className="flex w-[76vw] max-w-[272px] shrink-0 snap-start flex-col sm:w-[232px] xl:w-auto xl:min-w-0 xl:max-w-none xl:flex-1">
            <h3 className="flex items-baseline gap-2 border-b border-line pb-2 text-[14px] font-semibold">
              {label}
              <span className="tnum text-[13px] font-normal text-ink-2">{list.length}</span>
            </h3>
            <ul className={cn("-mx-1 mt-2 grid min-h-28 flex-1 content-start gap-2 rounded-[12px] p-1 transition-colors", drag.over === key && "bg-sky-tint")}>
              {list.map((it) => {
                const temp = isTemp(it);
                const late = lateWork(it, today);
                const done = it.checklist.filter((c) => c.done).length;
                return (
                  <li key={it.id} {...(temp ? {} : drag.source(it.id))} className={cn("relative rounded-[12px] border border-line bg-white p-2.5 transition-[border-color,opacity] hover:border-n-400", temp ? "opacity-60" : "cursor-grab active:cursor-grabbing", drag.dragId === it.id && "opacity-40")}>
                    <div data-item={it.id} aria-disabled={temp || undefined} {...(temp ? {} : press((el) => onOpen(it, el)))} className="line-clamp-3 cursor-pointer rounded-[6px] text-[14px] font-medium leading-snug hover:underline after:absolute after:inset-0 after:rounded-[12px]">
                      {it.title}
                    </div>
                    <p className="mt-1 text-[12.5px] leading-snug text-ink-2">
                      {[it.kind === "job" && PLANNER_KIND.job, it.brand].filter(Boolean).join(" · ")}
                      {(it.kind === "job" || it.brand) && <br />}
                      {it.date ? (
                        <span className={cn("tnum", late && "text-bad")}>
                          {dayLabel(it.date, today)}
                          {it.time && ` ${it.time}`}
                          {late && " เลยกำหนด"}
                        </span>
                      ) : (
                        "ยังไม่ลงวัน"
                      )}
                      {it.checklist.length > 0 && <span className="tnum">{` · ${done}/${it.checklist.length} ขั้น`}</span>}
                    </p>
                    {hasMoney(it) && (
                      <p className="mt-1 text-[12.5px]">
                        <span className="tnum font-semibold">{baht(it.amount)}</span> <span className={it.pay === "paid" ? "text-good" : "text-ink-2"}>{PAY_STATUS[it.pay]}</span>
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      {temp ? <span className="text-[12.5px] text-ink-2">กำลังเพิ่ม…</span> : <MiniSelect label={`ย้าย “${it.title}” ไปขั้น`} value={it.status} onChange={(v) => onStatus(it.id, v)} options={STATUS_OPTIONS} className="relative z-10 min-w-0" />}
                      <Platforms list={it.platforms} size={13} />
                    </div>
                  </li>
                );
              })}
              {list.length === 0 && <li className="px-1.5 pt-1 text-[13px] text-muted">{drag.dragId ? "วางที่นี่" : `ยังไม่มีใน “${PLANNER_STATUS[key]}”`}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

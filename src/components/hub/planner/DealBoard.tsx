"use client";

/**
 * Paid work as a pipeline, from the first message to the money: the creator's own deals, which move
 * by dragging or by the select, beside the jobs taken on Edity, which move by themselves.
 */
import Link from "next/link";
import { CRM_STAGES, type CrmStage, type OrderStatus, type PlannerItem, type PlannerOrder } from "@/lib/api/types";
import { ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { byDate, dayLabel, isTemp, lateWork, MiniSelect, monthKey, press, useDrag } from "./shared";

export const STAGE_OPTIONS = (Object.entries(CRM_STAGES) as [CrmStage, string][]).map(([k, v]) => [k, v] as const);

/** where a deal stands; one that was never placed is read from its work and its money */
export function stageOf(it: PlannerItem): CrmStage {
  if (it.crmStage) return it.crmStage;
  if (it.status === "posted") return it.pay === "waiting" ? "waiting_pay" : "done";
  if (it.status === "idea") return "lead";
  return it.draftUrl ? "draft_sent" : "producing";
}
const ORDER_STAGE: Partial<Record<OrderStatus, CrmStage>> = {
  awaiting_payment: "quoted",
  in_progress: "producing",
  revision_requested: "producing",
  draft_approved: "producing",
  draft_submitted: "draft_sent",
  posted: "waiting_pay",
  completed: "done",
};

export function DealBoard({ items, orders, month, today, onOpen, onStage }: { items: PlannerItem[]; orders: PlannerOrder[]; month: string; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void; onStage: (id: string, stage: CrmStage) => void }) {
  const drag = useDrag((id, place) => {
    const it = items.find((x) => x.id === id);
    if (it && stageOf(it) !== place) onStage(id, place as CrmStage);
  });
  // open deals of any month; finished ones only for the month being looked at
  const keep = (stage: CrmStage, date: string | undefined) => stage !== "done" || !date || monthKey(date) === month;
  const deals = items.filter((i) => i.kind === "job" && keep(stageOf(i), i.paidAt?.slice(0, 10) ?? i.date)).sort(byDate);
  const jobs = orders.filter((o) => ORDER_STAGE[o.status] && keep(ORDER_STAGE[o.status]!, o.date));

  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-3 sm:-mx-8 sm:scroll-px-8 sm:px-8 xl:mx-0 xl:px-0">
      {STAGE_OPTIONS.map(([key, label]) => {
        const mine = deals.filter((i) => stageOf(i) === key);
        const theirs = jobs.filter((o) => ORDER_STAGE[o.status] === key);
        const sum = mine.reduce((s, i) => s + i.amount, 0) + theirs.reduce((s, o) => s + o.net, 0);
        return (
          <section key={key} aria-label={`${label} ${mine.length + theirs.length} ดีล`} {...drag.target(key)} className="flex w-[72vw] max-w-[248px] shrink-0 snap-start flex-col sm:w-[212px]">
            <h3 className="border-b border-line pb-2 text-[14px] font-semibold">
              {label}
              <span className="tnum ml-2 text-[13px] font-normal text-ink-2">{mine.length + theirs.length || ""}</span>
              <span className="tnum block min-h-5 text-[13px] font-normal text-ink-2">{sum ? baht(sum) : ""}</span>
            </h3>
            <ul className={cn("-mx-1 mt-2 grid min-h-28 flex-1 content-start gap-2 rounded-[12px] p-1 transition-colors", drag.over === key && "bg-sky-tint")}>
              {theirs.map((o) => (
                <li key={o.id} className="relative rounded-[12px] bg-n-50 p-2.5 transition-colors hover:bg-n-100">
                  <Link href={`/orders/${o.id}`} className="line-clamp-2 text-[14px] font-medium leading-snug hover:underline after:absolute after:inset-0 after:rounded-[12px]">
                    {o.brand || o.title}
                  </Link>
                  <p className="mt-1 text-[12.5px] leading-snug text-ink-2">งานบน Edity · {ORDER_STATUS[o.status].label}</p>
                  <p className="tnum mt-1 text-[13px] font-semibold">{baht(o.net)}</p>
                </li>
              ))}
              {mine.map((it) => {
                const temp = isTemp(it);
                const late = lateWork(it, today);
                return (
                  <li key={it.id} {...(temp ? {} : drag.source(it.id))} className={cn("relative rounded-[12px] border border-line bg-white p-2.5 transition-[border-color,opacity] hover:border-n-400", temp ? "opacity-60" : "cursor-grab active:cursor-grabbing", drag.dragId === it.id && "opacity-40")}>
                    <div data-item={it.id} aria-disabled={temp || undefined} {...(temp ? {} : press((el) => onOpen(it, el)))} className="line-clamp-2 cursor-pointer rounded-[6px] text-[14px] font-medium leading-snug hover:underline after:absolute after:inset-0 after:rounded-[12px]">
                      {it.brand || it.title}
                    </div>
                    {it.brand && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink-2">{it.title}</p>}
                    <p className="tnum mt-1 text-[12.5px] text-ink-2">
                      {it.amount > 0 && <span className="mr-2 text-[13px] font-semibold text-ink">{baht(it.amount)}</span>}
                      {it.date && <span className={cn(late && "text-bad")}>{late ? `เลยกำหนด ${dayLabel(it.date, today)}` : dayLabel(it.date, today)}</span>}
                    </p>
                    {!temp && <MiniSelect label={`ย้าย “${it.brand || it.title}” ไปขั้น`} value={key} onChange={(v) => onStage(it.id, v)} options={STAGE_OPTIONS} className="relative z-10 mt-2" />}
                  </li>
                );
              })}
              {!mine.length && !theirs.length && <li className="px-1.5 pt-1 text-[13px] text-muted">{drag.dragId ? "วางที่นี่" : "ยังไม่มี"}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

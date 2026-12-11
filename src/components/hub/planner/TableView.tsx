"use client";

/**
 * Everything in rows: a real table on a wide screen, stacked rows on a phone.
 * Status and payment change right in the row; the rest opens the item's sheet.
 */
import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { PayStatus, PlannerItem, PlannerOrder, PlannerStatus } from "@/lib/api/types";
import { PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { dayLabel, entryOfItem, entryOfOrder, hasMoney, isTemp, lateDays, lateText, MiniSelect, monthKey, Platforms, stateOf, STATUS_OPTIONS, type Entry } from "./shared";
import type { ItemPatch } from "./usePlanner";

const PAY_OPTIONS = [
  ["waiting", PAY_STATUS.waiting],
  ["paid", PAY_STATUS.paid],
] as const satisfies readonly (readonly [PayStatus, string])[];

const none = <span className="text-muted">–</span>;

export function TableView({
  items,
  orders,
  month,
  monthName,
  today,
  onOpen,
  onPatch,
}: {
  items: PlannerItem[];
  orders: PlannerOrder[];
  month: string;
  monthName: string;
  today: string;
  onOpen: (it: PlannerItem, opener: HTMLElement) => void;
  onPatch: (id: string, patch: ItemPatch) => void;
}) {
  const [all, setAll] = useState(false);
  const [desc, setDesc] = useState(false);

  const rows: Entry[] = [
    ...items.filter((i) => all || !i.date || monthKey(i.date) === month).map(entryOfItem),
    ...orders.filter((o) => all || monthKey(o.date) === month).map(entryOfOrder),
  ].sort((a, b) => {
    // rows with no day always sit at the end, whichever way the dates run
    if (!a.date || !b.date) return a.date ? -1 : b.date ? 1 : 0;
    return (desc ? -1 : 1) * a.date.localeCompare(b.date) || (a.item?.time ?? "99").localeCompare(b.item?.time ?? "99");
  });

  const statusCell = (e: Entry) => {
    if (e.order) return <span>{stateOf(e, today).label}</span>;
    const it = e.item!;
    if (isTemp(it)) return <span className="text-ink-2">กำลังเพิ่ม…</span>;
    if (it.kind === "income") return none;
    return <MiniSelect label={`สถานะของ “${it.title}”`} value={it.status} onChange={(v: PlannerStatus) => onPatch(it.id, { status: v })} options={STATUS_OPTIONS} />;
  };
  const payCell = (e: Entry) => {
    if (e.order) return <span className={e.order.paid ? "text-good" : "text-ink-2"}>{e.order.paid ? PAY_STATUS.paid : PAY_STATUS.waiting}</span>;
    const it = e.item!;
    if (!hasMoney(it) || isTemp(it)) return none;
    return <MiniSelect label={`การรับเงินของ “${it.title}”`} value={it.pay === "paid" ? "paid" : "waiting"} onChange={(v) => onPatch(it.id, { pay: v })} options={PAY_OPTIONS} />;
  };
  const dateCell = (e: Entry, stacked: boolean) =>
    e.date ? (
      <span className={cn("tnum whitespace-nowrap", lateText(e, today) && "text-bad")}>
        {dayLabel(e.date, today)}
        {lateText(e, today) && <span className={stacked ? "block text-[12px]" : undefined}> เลย {lateDays(e, today)} วัน</span>}
      </span>
    ) : (
      <span className="text-ink-2">ยังไม่ลงวัน</span>
    );
  const title = (e: Entry, className: string) =>
    e.order ? (
      <Link href={`/orders/${e.order.id}`} className={cn(className, "hover:underline")}>
        {e.order.title}
      </Link>
    ) : (
      <button type="button" data-item={e.item!.id} disabled={isTemp(e.item!)} onClick={(ev) => onOpen(e.item!, ev.currentTarget)} className={cn(className, "text-left hover:underline disabled:opacity-60")}>
        {e.item!.title}
      </button>
    );
  const kindOf = (e: Entry) => (e.order ? "ออเดอร์ Edity" : PLANNER_KIND[e.item!.kind]);
  const brandOf = (e: Entry) => (e.order ? e.order.brand : e.item!.brand);
  const amount = (e: Entry) => (e.order ? e.order.net : hasMoney(e.item!) ? e.item!.amount : 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="ช่วงที่แสดง" className="inline-flex rounded-full border border-line p-0.5">
          {(
            [
              [false, monthName],
              [true, "ทุกเดือน"],
            ] as const
          ).map(([v, label]) => (
            <button key={label} type="button" aria-pressed={all === v} onClick={() => setAll(v)} className={cn("h-8 rounded-full px-3 text-[13.5px] transition-colors", all === v ? "bg-ink font-medium text-white" : "text-ink-2 hover:text-ink")}>
              {label}
            </button>
          ))}
        </div>
        <p className="tnum text-[13.5px] text-ink-2">{rows.length} รายการ</p>
        <button type="button" onClick={() => setDesc(!desc)} className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-2 text-[13.5px] text-ink-2 hover:bg-n-100 hover:text-ink md:hidden">
          วันที่ {desc ? "ใหม่ไปเก่า" : "เก่าไปใหม่"}
          {desc ? <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <ArrowUp className="h-3.5 w-3.5" aria-hidden />}
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-n-300 px-4 py-6 text-center text-[14px] text-ink-2">ยังไม่มีรายการใน{all ? "แพลนเนอร์" : monthName}</p>
      ) : (
        <>
          {/* wide screens */}
          <div className="hidden overflow-x-auto rounded-[14px] border border-line md:block">
            <table className="w-full min-w-[880px] border-collapse text-[14px]">
              <thead>
                <tr className="bg-n-50 text-left text-[12.5px] text-ink-2 [&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
                  <th scope="col">ชื่อ</th>
                  <th scope="col">ประเภท</th>
                  <th scope="col">สถานะ</th>
                  <th scope="col" aria-sort={desc ? "descending" : "ascending"}>
                    <button type="button" onClick={() => setDesc(!desc)} className="-mx-1 inline-flex items-center gap-1 rounded-[6px] px-1 font-medium hover:text-ink" title="สลับลำดับวันที่">
                      วันที่
                      {desc ? <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <ArrowUp className="h-3.5 w-3.5" aria-hidden />}
                    </button>
                  </th>
                  <th scope="col">แบรนด์</th>
                  <th scope="col">ลงที่</th>
                  <th scope="col" className="text-right">
                    เงิน
                  </th>
                  <th scope="col">รับเงิน</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.key} className="h-12 border-t border-line-2 align-middle [&>td]:px-3 [&>td]:py-1.5">
                    <th scope="row" className="max-w-[260px] px-3 py-1.5 text-left font-medium">
                      {title(e, "block max-w-full truncate")}
                    </th>
                    <td className="whitespace-nowrap text-ink-2">{kindOf(e)}</td>
                    <td>{statusCell(e)}</td>
                    <td>{dateCell(e, true)}</td>
                    <td className="max-w-[140px] truncate text-ink-2">{brandOf(e) || none}</td>
                    <td>{e.item?.platforms.length ? <Platforms list={e.item.platforms} /> : none}</td>
                    <td className="tnum text-right font-medium">{amount(e) ? baht(amount(e)) : none}</td>
                    <td>{payCell(e)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* phones: the same rows, stacked */}
          <ul className="divide-y divide-line-2 border-y border-line-2 md:hidden">
            {rows.map((e) => (
              <li key={e.key} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  {title(e, "flex min-h-10 min-w-0 items-center text-[15px] font-medium leading-snug")}
                  {amount(e) > 0 && <span className="tnum shrink-0 text-[14.5px] font-semibold">{baht(amount(e))}</span>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2">
                  <span>{kindOf(e)}</span>
                  {brandOf(e) && <span>{brandOf(e)}</span>}
                  {dateCell(e, false)}
                  {e.item && <Platforms list={e.item.platforms} size={13} />}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px]">
                  {e.item?.kind === "income" ? null : statusCell(e)}
                  {(e.order || (e.item && hasMoney(e.item))) && payCell(e)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

"use client";

/**
 * What the planner's views share: dates (kept as the YYYY-MM-DD text the creator typed, never
 * shifted through a time zone), the rules for what counts as late or as money, and the small
 * pieces every view draws the same way.
 */
import { useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  PLANNER_STATUS,
  type PlannerItem,
  type PlannerKind,
  type PlannerOrder,
  type PlannerStatus,
  type Platform,
} from "@/lib/api/types";
import { ORDER_STATUS, PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { Mark, type MarkKind } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Facts } from "@/components/ui/Facts";

/* ---------------- dates ---------------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** local midnight of a YYYY-MM-DD */
export const dayOf = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = dayOf(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
/** whole days from `a` to `b` (positive when b is later) */
export const daysBetween = (a: string, b: string) => Math.round((dayOf(b).getTime() - dayOf(a).getTime()) / 86_400_000);
export const monthKey = (s: string) => s.slice(0, 7);
export const shiftMonth = (key: string, n: number) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const WEEKDAYS_LONG = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

/** "ธันวาคม 2569" */
export const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y + 543}`;
};
export const monthShort = (key: string) => MONTHS_SHORT[Number(key.split("-")[1]) - 1];
/** "18 ธ.ค." (with the year when it is not this year) */
export const dayLabel = (s: string, today: string) => {
  const d = dayOf(s);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${s.slice(0, 4) === today.slice(0, 4) ? "" : ` ${d.getFullYear() + 543}`}`;
};
/** "วันนี้" · "พรุ่งนี้" · "ศ. 18 ธ.ค." */
export const dayHeading = (s: string, today: string) => {
  const n = daysBetween(today, s);
  if (n === 0) return "วันนี้";
  if (n === 1) return "พรุ่งนี้";
  return `${WEEKDAYS[dayOf(s).getDay()]}. ${dayLabel(s, today)}`;
};
export const dayLong = (s: string, today: string) => `วัน${WEEKDAYS_LONG[dayOf(s).getDay()]}ที่ ${dayLabel(s, today)}`;

/** the weeks a month's grid shows, Sunday first; days outside the month fill the first and last week */
export function monthGrid(key: string): string[][] {
  const first = dayOf(`${key}-01`);
  const start = addDays(`${key}-01`, -first.getDay());
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i));
    if (w > 3 && monthKey(week[0]) !== key) break;
    weeks.push(week);
  }
  return weeks;
}

/* ---------------- one row of the planner: the creator's own item, or an Edity order ---------------- */
export type Entry = { key: string; date?: string; item?: PlannerItem; order?: PlannerOrder };

export const entryOfItem = (item: PlannerItem): Entry => ({ key: item.id, date: item.date, item });
export const entryOfOrder = (order: PlannerOrder): Entry => ({ key: `o:${order.id}`, date: order.date, order });

/** an item still being created on the server: shown, but not yet editable */
export const isTemp = (it: PlannerItem) => it.id.startsWith("tmp_");

/** money counts for hired work and income only; a clip of your own never carries an amount */
export const hasMoney = (it: PlannerItem) => it.kind !== "content" && it.amount > 0 && it.pay !== "none";
/** work whose day has passed without being posted */
export const lateWork = (it: PlannerItem, today: string) => it.kind !== "income" && !!it.date && it.date < today && it.status !== "posted";
/** money whose day has passed without arriving */
export const latePay = (it: PlannerItem, today: string) => hasMoney(it) && it.pay === "waiting" && !!it.date && it.date < today;
export const isLate = (it: PlannerItem, today: string) => lateWork(it, today) || latePay(it, today);
/** nothing left to do or to wait for */
export const isDone = (it: PlannerItem) => (it.kind === "income" || it.status === "posted") && it.pay !== "waiting";

/** order states where the next move is the creator's */
const ORDER_MINE = ["in_progress", "revision_requested", "draft_approved"];
const ORDER_OPEN = [...ORDER_MINE, "draft_submitted"];
export const orderLate = (o: PlannerOrder, today: string) => ORDER_MINE.includes(o.status) && o.date < today;
export const orderOpen = (o: PlannerOrder) => ORDER_OPEN.includes(o.status);

const byTime = (a: PlannerItem, b: PlannerItem) => (a.time ?? "99").localeCompare(b.time ?? "99") || a.createdAt.localeCompare(b.createdAt);
/** by day, then by time; items with no day come last */
export const byDate = (a: PlannerItem, b: PlannerItem) => (a.date ?? "9").localeCompare(b.date ?? "9") || byTime(a, b);
const entryOrder = (a: Entry, b: Entry) => (a.date ?? "9").localeCompare(b.date ?? "9") || (a.item && b.item ? byTime(a.item, b.item) : a.item ? -1 : b.item ? 1 : 0);

/** every dated entry, grouped by its day; within a day the creator's own items come before Edity orders */
export function entriesByDay(items: PlannerItem[], orders: PlannerOrder[]) {
  const map = new Map<string, Entry[]>();
  const all = [...items.filter((i) => i.date).map(entryOfItem), ...orders.map(entryOfOrder)].sort(entryOrder);
  for (const e of all) map.set(e.date!, [...(map.get(e.date!) ?? []), e]);
  return map;
}

export const amountOf = (e: Entry) => (e.item ? e.item.amount : e.order!.net);
export const paidOf = (e: Entry) => (e.item ? e.item.pay === "paid" : e.order!.paid);
export const lateDays = (e: Entry, today: string) => (e.date && e.date < today ? daysBetween(e.date, today) : 0);
/** how late, in the words the creator needs: the work, the money, or both */
export function lateText(e: Entry, today: string) {
  const n = lateDays(e, today);
  if (!n) return null;
  if (e.order) return orderLate(e.order, today) ? `เลยกำหนดส่ง ${n} วัน` : null;
  const it = e.item!;
  if (lateWork(it, today)) return latePay(it, today) ? `เลยวันที่ตั้งไว้ ${n} วัน ยังไม่ได้โพสต์และยังไม่ได้รับเงิน` : `เลยวันที่ตั้งไว้ ${n} วัน ยังไม่ได้โพสต์`;
  return latePay(it, today) ? `เลยวันที่ตั้งไว้ ${n} วัน ยังไม่ได้รับเงิน` : null;
}

/** the questions the summary answers; each one is also a filter on the list */
export type Filter = "paid" | "waiting" | "due" | "late" | "nodate";
const total = (list: Entry[]) => list.reduce((s, e) => s + amountOf(e), 0);

export function summarise(items: PlannerItem[], orders: PlannerOrder[], month: string, today: string) {
  const money = (m: string) => [...items.filter((i) => hasMoney(i) && i.date && monthKey(i.date) === m).map(entryOfItem), ...orders.filter((o) => o.net > 0 && monthKey(o.date) === m).map(entryOfOrder)].sort(entryOrder);
  const now = money(month);
  const before = money(shiftMonth(month, -1));
  const soon = addDays(today, 7);
  const lists: Record<Filter, Entry[]> = {
    paid: now.filter(paidOf),
    waiting: now.filter((e) => !paidOf(e)),
    due: [
      ...items.filter((i) => i.kind !== "income" && i.status !== "posted" && i.date && i.date >= today && i.date <= soon).map(entryOfItem),
      ...orders.filter((o) => orderOpen(o) && o.date >= today && o.date <= soon).map(entryOfOrder),
    ].sort(entryOrder),
    late: [...items.filter((i) => isLate(i, today)).map(entryOfItem), ...orders.filter((o) => orderLate(o, today)).map(entryOfOrder)].sort(entryOrder),
    nodate: items.filter((i) => hasMoney(i) && !i.date).map(entryOfItem),
  };
  return {
    lists,
    paid: total(lists.paid),
    waiting: total(lists.waiting),
    nodate: total(lists.nodate),
    /** last month, for the one sentence of comparison; null when it holds nothing */
    before: before.length ? { paid: total(before.filter(paidOf)), waiting: total(before.filter((e) => !paidOf(e))) } : null,
  };
}
export type Summary = ReturnType<typeof summarise>;

const MARK: Record<PlannerStatus, MarkKind> = { idea: "wait", script: "now", shoot: "now", edit: "now", ready: "now", posted: "tick" };

/** the mark and the words for where an entry stands */
export function stateOf(e: Entry, today: string): { mark: MarkKind; label: string; tone: string } {
  if (e.order) {
    const s = ORDER_STATUS[e.order.status];
    return { mark: orderLate(e.order, today) ? "strike" : s.mark, label: s.label, tone: e.order.status === "completed" ? "text-good" : orderLate(e.order, today) ? "text-bad" : "text-ink" };
  }
  const it = e.item!;
  if (it.kind === "income") return it.pay === "paid" ? { mark: "tick", label: PAY_STATUS.paid, tone: "text-good" } : { mark: latePay(it, today) ? "strike" : "wait", label: PAY_STATUS.waiting, tone: latePay(it, today) ? "text-bad" : "text-ink-2" };
  if (lateWork(it, today)) return { mark: "strike", label: `${PLANNER_STATUS[it.status]} เลยกำหนด`, tone: "text-bad" };
  return { mark: MARK[it.status], label: PLANNER_STATUS[it.status], tone: it.status === "posted" ? "text-good" : it.status === "idea" ? "text-ink-2" : "text-ink" };
}

/** what an entry is, told by an icon and a tint together: the calendar, the lists and the key under the month read from here */
export type EntryKind = PlannerKind | "order";
export const kindOf = (e: Entry): EntryKind => (e.order ? "order" : e.item!.kind);
export const KIND_LOOK: Record<EntryKind, { label: string; icon: DuoName; tint: string; dot: string }> = {
  content: { label: PLANNER_KIND.content, icon: "video", tint: "bg-white shadow-note", dot: "bg-n-400" },
  job: { label: PLANNER_KIND.job, icon: "briefcase", tint: "bg-note-sky", dot: "bg-sky-deep" },
  order: { label: "ออเดอร์ Edity", icon: "shield", tint: "bg-lilac", dot: "bg-ink" },
  income: { label: PLANNER_KIND.income, icon: "coin", tint: "bg-good-tint", dot: "bg-good" },
};
export const entryLate = (e: Entry, today: string) => (e.order ? orderLate(e.order, today) : isLate(e.item!, today));
export const entryDone = (e: Entry) => (e.order ? e.order.status === "completed" : isDone(e.item!));

export const KIND_OPTIONS = (Object.entries(PLANNER_KIND) as [PlannerKind, string][]).map(([k, v]) => [k, v] as const);
export const STATUS_OPTIONS = (Object.entries(PLANNER_STATUS) as [PlannerStatus, string][]).map(([k, v]) => [k, v] as const);

/* ---------------- small pieces ---------------- */
export function Platforms({ list, size = 14 }: { list: Platform[]; size?: number }) {
  if (!list.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {list.map((p) => (
        <PlatformIcon key={p} p={p} size={size} />
      ))}
    </span>
  );
}

/** the amount and whether it has arrived, in words */
export function Money({ amount, paid, late, className }: { amount: number; paid: boolean; late?: boolean; className?: string }) {
  return (
    <span className={cn("shrink-0 text-right", className)}>
      <span className="tnum block font-semibold">{baht(amount)}</span>
      <span className={cn("block text-sm", paid ? "text-good" : late ? "text-bad" : "text-ink-2")}>{paid ? PAY_STATUS.paid : PAY_STATUS.waiting}</span>
    </span>
  );
}

/** the square at the start of a row: what kind of entry it is, red when its day has passed */
export function KindTile({ e, today, className }: { e: Entry; today: string; className?: string }) {
  const kind = kindOf(e);
  const look = KIND_LOOK[kind];
  return (
    <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-xl", entryLate(e, today) ? "bg-bad-tint" : kind === "content" ? "bg-n-100" : look.tint, className)}>
      <Duo name={look.icon} size={20} />
      <span className="sr-only">{look.label} </span>
      {entryDone(e) && (
        <span className="absolute -bottom-1 -right-1 grid size-4.5 place-items-center rounded-full bg-white text-good shadow-note">
          <Mark kind="tick" className="h-3 w-3" />
        </span>
      )}
    </span>
  );
}

/**
 * One entry as a list row: its kind, the title, a line of facts, and the money if there is any.
 * An item opens its sheet; an Edity order goes to the order page (it is changed there, not here).
 */
export function EntryRow({ e, today, onOpen, extra, showDate }: { e: Entry; today: string; onOpen: (it: PlannerItem, opener: HTMLElement) => void; extra?: ReactNode; showDate?: boolean }) {
  const st = stateOf(e, today);
  const body = (title: string, facts: (string | false | undefined)[], money: ReactNode) => (
    <>
      <KindTile e={e} today={today} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[0.9375rem] font-medium">{title}</span>
        <Facts as="span" className="text-sm text-ink-2">
          <span className={st.tone}>{st.label}</span>
          {facts.filter(Boolean)}
        </Facts>
        {extra}
      </span>
      {money}
    </>
  );
  const row = "flex w-full items-start gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-n-100";
  if (e.order) {
    const o = e.order;
    return (
      <Link href={`/orders/${o.id}`} className={row}>
        {body(o.title, ["ออเดอร์ Edity", o.brand, showDate && dayLabel(o.date, today)], <Money amount={o.net} paid={o.paid} />)}
      </Link>
    );
  }
  const it = e.item!;
  return (
    <button type="button" data-item={it.id} disabled={isTemp(it)} onClick={(ev) => onOpen(it, ev.currentTarget)} className={cn(row, "disabled:opacity-60")}>
      {body(
        it.title,
        [isTemp(it) && "กำลังเพิ่ม…", it.brand, it.time, showDate && it.date && dayLabel(it.date, today)],
        hasMoney(it) ? <Money amount={it.amount} paid={it.pay === "paid"} late={latePay(it, today)} /> : it.platforms.length ? <span className="pt-1.5"><Platforms list={it.platforms} /></span> : null,
      )}
    </button>
  );
}

/** a small native select: works with touch and keyboard, where dragging does not */
export function MiniSelect<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string; className?: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={cn(
        "h-9 max-w-full cursor-pointer appearance-none truncate rounded-full bg-raise bg-[length:12px] bg-[right_11px_center] bg-no-repeat pl-3.5 pr-7.5 text-sm text-ink shadow-raise transition-colors hover:bg-raise-hover pointer-coarse:h-11",
        className,
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5 8l5 5 5-5' fill='none' stroke='%2316191d' stroke-width='1.8' stroke-linecap='round'/%3E%3C/svg%3E\")",
      }}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

/* ---------------- pressing and dragging ---------------- */
/**
 * Makes a plain element act as a button. Draggable things use this instead of <button>,
 * because Firefox does not start a drag from a real button.
 */
export const press = (fn: (el: HTMLElement) => void) => ({
  role: "button" as const,
  tabIndex: 0,
  onClick: (e: MouseEvent<HTMLElement>) => fn(e.currentTarget),
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    fn(e.currentTarget);
  },
});

/**
 * Native drag and drop of one item onto named places (a day, a status). It is a shortcut for a
 * mouse; the same move is always possible from a select or from the item's sheet.
 */
export function useDrag(onMove: (id: string, place: string) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const source = (id: string) => ({
    draggable: true,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      e.dataTransfer.setData("text/plain", id);
      e.dataTransfer.effectAllowed = "move";
      setDragId(id);
    },
    onDragEnd: () => {
      setDragId(null);
      setOver(null);
    },
  });
  const target = (place: string) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== place) setOver(place);
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === place ? null : o));
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      const id = dragId ?? e.dataTransfer.getData("text/plain");
      setDragId(null);
      setOver(null);
      if (id) onMove(id, place);
    },
  });
  return { dragId, over, source, target };
}

/* ---------------- a value remembered in this browser ---------------- */
const listeners = new Set<() => void>();
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const subscribe = (on: () => void) => {
  listeners.add(on);
  window.addEventListener("storage", on);
  return () => {
    listeners.delete(on);
    window.removeEventListener("storage", on);
  };
};
/** like useState, kept in localStorage; a render with no browser (the server's) uses `fallback` */
export function useStored<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const value = raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = (v: T) => {
    try {
      localStorage.setItem(key, v);
    } catch {
      /* private mode: the choice is not kept */
    }
    listeners.forEach((l) => l());
  };
  return [value, set];
}

/* ---------------- CSV ---------------- */
/** a cell that a spreadsheet reads as text: quotes doubled, and no formula can start it */
export const csvCell = (v: string | number | undefined) => {
  let s = v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

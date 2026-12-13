"use client";

/**
 * Creator Hub planner: the clips a creator will make, the jobs they took and the money that is
 * due, kept as one list and looked at three ways (calendar, board, table).
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Columns3, Download, Handshake, Plus, Rows3, X } from "lucide-react";
import { DEAL_TYPES, PLANNER_STATUS, PLATFORMS, type PlannerItem, type PlannerKind } from "@/lib/api/types";
import { ORDER_STATUS, PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { BoardView } from "./BoardView";
import { DealBoard } from "./DealBoard";
import { CalendarView } from "./CalendarView";
import { EditSheet, NewSheet, TEMPLATES } from "./ItemSheet";
import { addDays, byDate, csvCell, hasMoney, monthKey, monthLabel, monthShort, summarise, useStored, ymd, type Filter } from "./shared";
import { DrillList, MonthSummary } from "./Summary";
import { TableView } from "./TableView";
import { Upcoming } from "./Upcoming";
import { ScriptStudio } from "./ScriptStudio";
import { newId, usePlanner, type NewItem } from "./usePlanner";

const VIEWS = [
  ["calendar", "ปฏิทิน", CalendarDays],
  ["board", "บอร์ด", Columns3],
  ["deals", "ดีล", Handshake],
  ["table", "ตาราง", Rows3],
] as const;
type View = (typeof VIEWS)[number][0];
const VIEW_KEYS = VIEWS.map((v) => v[0]);

const SAMPLE = "ตัวอย่าง:";
const todayYmd = () => ymd(new Date());

/** three real rows that show what each kind looks like; the creator deletes them when done looking */
function samples(today: string): NewItem[] {
  const steps = (key: string, done: number) => (TEMPLATES.find((t) => t.key === key)?.steps ?? []).map((text, i) => ({ id: newId("c"), text, done: i < done }));
  return [
    { kind: "content", title: `${SAMPLE} 5 ของใช้ที่ซื้อซ้ำ`, status: "script", date: addDays(today, 2), platforms: ["tiktok"], notes: "เปิดด้วยของที่ใช้หมดไวที่สุด" },
    { kind: "job", title: `${SAMPLE} รีวิวเซรั่มให้แบรนด์`, status: "shoot", date: addDays(today, 5), time: "18:00", platforms: ["tiktok", "instagram"], brand: "แบรนด์ตัวอย่าง", dealType: "paid", amount: 3500, pay: "waiting", checklist: steps("review", 3) },
    { kind: "income", title: `${SAMPLE} ค่าคอมมิชชันปักตะกร้า`, date: today, brand: "ร้านตัวอย่าง", dealType: "affiliate", amount: 1200, pay: "paid" },
  ];
}

type SheetTarget = { mode: "new"; kind: PlannerKind; date?: string; key: string } | { mode: "edit"; id: string };

export function Planner() {
  const p = usePlanner();
  const { items, orders } = p;
  const [today] = useState(todayYmd);
  const [month, setMonthKey] = useState(() => monthKey(today));
  const [day, setDayKey] = useState(today);
  const [view, setView] = useStored<View>("edity:planner:view", "calendar", VIEW_KEYS);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [text, setText] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const quick = useRef<HTMLInputElement>(null);

  const list = useMemo(() => items ?? [], [items]);
  const sum = useMemo(() => summarise(list, orders, month, today), [list, orders, month, today]);
  const empty = items !== null && items.length === 0;
  const blank = empty && orders.length === 0;
  const sampleRows = list.filter((i) => i.title.startsWith(SAMPLE));
  const name = monthLabel(month);

  // an empty planner starts with the cursor where the first idea goes
  useEffect(() => {
    if (empty) quick.current?.focus();
  }, [empty]);

  const setMonth = (m: string) => {
    setMonthKey(m);
    setDayKey(m === monthKey(today) ? today : `${m}-01`);
  };
  const setDay = (d: string) => {
    setDayKey(d);
    if (monthKey(d) !== month) setMonthKey(monthKey(d));
  };

  const openItem = (it: PlannerItem, el: HTMLElement) => {
    opener.current = el;
    setSheet({ mode: "edit", id: it.id });
  };
  const openNew = (kind: PlannerKind, el: HTMLElement, date?: string) => {
    opener.current = el;
    setSheet({ mode: "new", kind, date, key: newId("n") });
  };
  /** close the sheet and put focus back where it came from (or on the item, if its row was redrawn) */
  const close = () => {
    const was = sheet;
    const el = opener.current;
    setSheet(null);
    requestAnimationFrame(() => {
      const shown = (x: HTMLElement | null | undefined) => !!x && x.isConnected && x.offsetParent !== null;
      if (shown(el)) return el!.focus();
      // the opener is gone (its item moved or was deleted): the item's new row, else the view switch
      const again = was?.mode === "edit" ? [...document.querySelectorAll<HTMLElement>(`[data-item="${was.id}"]`)].find(shown) : null;
      (again ?? document.querySelector<HTMLElement>('[data-views] button[aria-pressed="true"]') ?? quick.current)?.focus({ preventScroll: true });
    });
  };

  const quickAdd = (e: FormEvent) => {
    e.preventDefault();
    const title = text.trim().slice(0, 120);
    if (!title) return;
    setText("");
    void p.create({ title, kind: "content", status: "idea" });
  };

  const addSamples = async () => {
    setSeeding(true);
    for (const s of samples(today)) await p.create(s);
    setSeeding(false);
  };

  const downloadCsv = () => {
    const rows: (string | number | undefined)[][] = [
      ...list
        .filter((i) => i.date && monthKey(i.date) === month)
        .sort(byDate)
        .map((i) => [
          i.date,
          i.time,
          PLANNER_KIND[i.kind],
          i.title,
          i.kind === "income" ? "" : PLANNER_STATUS[i.status],
          i.brand,
          i.platforms.map((x) => PLATFORMS[x]).join(" / "),
          i.dealType ? DEAL_TYPES[i.dealType] : "",
          hasMoney(i) ? i.amount : undefined,
          hasMoney(i) ? PAY_STATUS[i.pay] : "",
          i.postUrl,
          i.views,
          i.notes,
        ]),
      ...orders.filter((o) => monthKey(o.date) === month).map((o) => [o.date, "", "ออเดอร์ Edity", o.title, ORDER_STATUS[o.status].label, o.brand, "", "", o.net, o.paid ? PAY_STATUS.paid : PAY_STATUS.waiting, "", undefined, ""]),
    ];
    if (!rows.length) return p.say(`${name}ยังไม่มีรายการที่ลงวันไว้ จึงไม่มีอะไรให้ดาวน์โหลด`);
    const head = ["วันที่", "เวลา", "ประเภท", "ชื่อ", "สถานะ", "แบรนด์หรือนายจ้าง", "แพลตฟอร์ม", "รูปแบบค่าตอบแทน", "จำนวนเงิน (บาท)", "การรับเงิน", "ลิงก์โพสต์", "ยอดวิว", "โน้ต"];
    // the BOM lets Excel read Thai; CRLF is what a spreadsheet expects between rows
    const csv = "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `edity-planner-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const editing = sheet?.mode === "edit" ? list.find((i) => i.id === sheet.id) : undefined;
  const inMonth = list.filter((i) => !i.date || monthKey(i.date) === month);

  return (
    <Page>
      <PageHead
        title="แพลนเนอร์"
        sub="คลิปที่จะทำ งานที่รับไว้ และเงินที่ต้องได้ อยู่ในที่เดียว"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {!blank && items && (
              <Button variant="quiet" size="sm" onClick={downloadCsv} title={`ดาวน์โหลดรายการของ${name}เป็นไฟล์ CSV`}>
                <Download className="h-4 w-4" aria-hidden />
                CSV {monthShort(month)}
              </Button>
            )}
            <Button variant="line" size="sm" disabled={!items} onClick={() => setScriptOpen(true)}>
              เขียนสคริปต์ก่อนถ่าย
            </Button>
          </div>
        }
      />

      {p.notice && (
        <div role="alert" className="mt-4 flex items-start gap-2 text-[14.5px] text-bad">
          <p className="min-w-0 flex-1">{p.notice}</p>
          <button type="button" onClick={() => p.say(null)} aria-label="ปิดข้อความนี้" className="-my-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-bad-tint">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      {/* quick add */}
      <div className="mt-6 flex flex-wrap items-start gap-2">
        <form onSubmit={quickAdd} className="flex min-w-0 flex-1 basis-[320px] gap-2">
          <input ref={quick} value={text} onChange={(e) => setText(e.target.value)} maxLength={120} disabled={!items} placeholder="เพิ่มไอเดียหรืองาน…" aria-label="เพิ่มไอเดียหรืองาน" aria-describedby="quick-hint" enterKeyHint="done" className={inputClass} />
          <Button type="submit" disabled={!items || !text.trim()} className="shrink-0">
            เพิ่ม
          </Button>
        </form>
        <div className="flex gap-2">
          <Button variant="line" disabled={!items} onClick={(e) => openNew("job", e.currentTarget)}>
            <Plus className="h-4 w-4" aria-hidden />
            งานจ้าง
          </Button>
          <Button variant="line" disabled={!items} onClick={(e) => openNew("income", e.currentTarget)}>
            <Plus className="h-4 w-4" aria-hidden />
            รายรับ
          </Button>
        </div>
        <p id="quick-hint" className="w-full text-[13px] text-ink-2">
          พิมพ์แล้วกด Enter เก็บเป็นไอเดียไว้ก่อน วันและรายละเอียดใส่ทีหลังได้
        </p>
      </div>

      {p.loadError && !items && (
        <div role="alert" className="mt-8">
          <p className="text-[15px] text-bad">โหลดแพลนเนอร์ไม่ได้ ({p.loadError})</p>
          <Button variant="line" size="sm" className="mt-3" onClick={p.reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      )}
      {p.loading && (
        <div aria-busy="true" aria-label="กำลังโหลด" className="mt-8 grid gap-3">
          <div className="h-[92px] animate-pulse rounded-[16px] bg-n-100" />
          <div className="h-[320px] animate-pulse rounded-[14px] bg-n-100" />
        </div>
      )}

      {empty && (
        <section aria-labelledby="empty-h" className="mt-8 rounded-[16px] border border-dashed border-n-300 px-5 py-6 sm:px-7 sm:py-7">
          <h2 id="empty-h" className="text-[1.1rem] font-bold leading-tight">
            แพลนเนอร์ยังว่างอยู่
          </h2>
          <p className="mt-1.5 max-w-[64ch] text-[14.5px] text-ink-2">ที่นี่เก็บคลิปที่คุณจะทำพร้อมขั้นตอนของแต่ละคลิป งานจ้างพร้อมวันส่ง และเงินที่ได้รับแล้วหรือยังรออยู่</p>
          <p className="mt-1 max-w-[64ch] text-[14.5px] text-ink-2">พิมพ์ไอเดียแรกในช่องด้านบน หรือใส่ตัวอย่าง 3 รายการดูก่อนก็ได้ ลบออกได้ทุกเมื่อ</p>
          <Button variant="line" className="mt-4" onClick={addSamples} disabled={seeding}>
            {seeding ? "กำลังใส่ตัวอย่าง…" : "ลองใส่ตัวอย่างให้ดู"}
          </Button>
        </section>
      )}

      {items && !blank && (
        <>
          {sampleRows.length > 0 && (
            <p className="mt-4 text-[14px] text-ink-2">
              มีรายการตัวอย่าง {sampleRows.length} รายการ และตัวเลขด้านล่างนับรวมอยู่ด้วย{" "}
              <button type="button" onClick={() => sampleRows.forEach((i) => void p.remove(i.id))} className="font-medium text-ink underline">
                ลบตัวอย่างออก
              </button>
            </p>
          )}

          <div className="mt-8">
            <MonthSummary month={month} today={today} sum={sum} filter={filter} onFilter={setFilter} onMonth={setMonth} />
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div role="group" aria-label="มุมมอง" data-views className="inline-flex rounded-full border border-line p-0.5">
              {VIEWS.map(([key, label, Icon]) => {
                const on = !filter && view === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setView(key);
                      setFilter(null);
                    }}
                    className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] transition-colors", on ? "bg-ink font-medium text-white" : "text-ink-2 hover:text-ink")}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                    {label}
                  </button>
                );
              })}
            </div>
            {!filter && view === "board" && <p className="text-[13.5px] text-ink-2">งานของ{name} และที่ยังไม่ลงวัน</p>}
            {!filter && view === "deals" && <p className="text-[13.5px] text-ink-2">งานจ้างทุกเดือนที่ยังไม่จบ และที่จบใน{name}</p>}
          </div>

          <div className="mt-4">
            {filter ? (
              <DrillList filter={filter} sum={sum} month={month} today={today} onOpen={openItem} onClear={() => setFilter(null)} />
            ) : view === "calendar" ? (
              <CalendarView
                month={month}
                day={day}
                today={today}
                items={list}
                orders={orders}
                onDay={setDay}
                onOpen={openItem}
                onAdd={(date, el) => openNew("content", el, date)}
                onMove={(id, date) => void p.patch(id, date ? { date } : { date: null, time: null })}
              />
            ) : view === "board" ? (
              <BoardView items={inMonth} today={today} onOpen={openItem} onStatus={(id, status) => void p.patch(id, { status })} />
            ) : view === "deals" ? (
              <DealBoard items={list} orders={orders} month={month} today={today} onOpen={openItem} onStage={(id, crmStage) => void p.patch(id, { crmStage })} />
            ) : (
              <TableView items={list} orders={orders} month={month} monthName={name} today={today} onOpen={openItem} onPatch={(id, patch) => void p.patch(id, patch)} />
            )}
          </div>

          <div className="mt-12">
            <Upcoming items={list} orders={orders} today={today} onOpen={openItem} />
          </div>
        </>
      )}

      {sheet?.mode === "new" && <NewSheet key={sheet.key} kind={sheet.kind} date={sheet.date} today={today} planner={p} onClose={close} />}
      {editing && <EditSheet key={editing.id} item={editing} items={list} today={today} planner={p} onClose={close} />}
      {scriptOpen && (
        <ScriptStudio
          saveLabel="เก็บเป็นไอเดียในแพลนเนอร์"
          onSave={async (script) => {
            const r = await p.create({ kind: "content", title: script.product.slice(0, 120), status: "script", platforms: ["tiktok"], scriptData: script }, { quiet: true });
            return r.ok ? undefined : r.error;
          }}
          onClose={() => setScriptOpen(false)}
        />
      )}
    </Page>
  );
}

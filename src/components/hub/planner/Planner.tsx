"use client";

/**
 * Creator Hub planner: the clips a creator will make, the jobs they took and the money that is
 * due, kept as one list and looked at three ways (calendar, board, table).
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { DEAL_TYPES, PLANNER_STATUS, PLATFORMS, type PlannerItem, type PlannerKind } from "@/lib/api/types";
import { ORDER_STATUS, PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Segmented } from "@/components/ui/Pick";
import { inputClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { BoardView } from "./BoardView";
import { DealBoard } from "./DealBoard";
import { CalendarView } from "./CalendarView";
import { EditSheet, NewSheet, TEMPLATES } from "./ItemSheet";
import { addDays, byDate, csvCell, hasMoney, monthKey, monthLabel, monthShort, summarise, ymd, type Filter } from "./shared";
import { useStored } from "@/lib/util/use-stored";
import { DrillList, MonthBar, MonthSummary } from "./Summary";
import { TableView } from "./TableView";
import { Upcoming } from "./Upcoming";
import { ScriptStudio } from "./ScriptStudio";
import { newId, usePlanner, type NewItem } from "./usePlanner";
import { Skeleton } from "@/components/ui/Skeleton";

const VIEWS = [
  ["calendar", "ปฏิทิน"],
  ["board", "บอร์ด"],
  ["deals", "ดีล"],
  ["table", "ตาราง"],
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
      // after a deletion by keyboard "เลิกทำ" has it already
      if (document.activeElement?.closest("[role=status]")) return;
      const shown = (x: HTMLElement | null | undefined) => !!x && x.isConnected && x.offsetParent !== null;
      if (shown(el)) return el!.focus();
      // the opener is gone (its item moved or was deleted): the item's new row, else the view switch
      const again = was?.mode === "edit" ? [...document.querySelectorAll<HTMLElement>(`[data-item="${was.id}"]`)].find(shown) : null;
      (again ?? document.querySelector<HTMLElement>('[data-views] button[aria-checked="true"]') ?? quick.current)?.focus({ preventScroll: true });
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

  const beside = !filter && view === "calendar";

  return (
    <Page>
      <PageHead
        title="แพลนเนอร์"
        sub="คลิปที่จะทำ งานที่รับไว้ และเงินที่ต้องได้ อยู่ในที่เดียว"
        action={
          <>
            {!blank && items && (
              <Button variant="quiet" onClick={downloadCsv} title={`ดาวน์โหลดรายการของ${name}เป็นไฟล์ CSV`}>
                <Duo name="download" size={18} />
                CSV {monthShort(month)}
              </Button>
            )}
            <Button variant="line" disabled={!items} onClick={() => setScriptOpen(true)}>
              เขียนสคริปต์ก่อนถ่าย
            </Button>
          </>
        }
      />

      {p.notice && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-bad-tint py-1.5 pl-4 pr-1.5 text-sm text-bad">
          <p className="min-w-0 flex-1 py-2">{p.notice}</p>
          <button type="button" onClick={() => p.say(null)} aria-label="ปิดข้อความนี้" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white pointer-coarse:size-11">
            <X size={16} aria-hidden />
          </button>
        </div>
      )}

      {/* quick add */}
      <Card as="div" className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2.5 !p-3 sm:!p-3.5">
        <form onSubmit={quickAdd} className="flex min-w-0 flex-1 basis-[320px] gap-2">
          <input ref={quick} value={text} onChange={(e) => setText(e.target.value)} maxLength={120} disabled={!items} placeholder="เพิ่มไอเดียหรืองาน…" aria-label="เพิ่มไอเดียหรืองาน" aria-describedby="quick-hint" enterKeyHint="done" className={inputClass} />
          <Button type="submit" disabled={!items || !text.trim()} className="shrink-0">
            เพิ่ม
          </Button>
        </form>
        <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          <Button variant="line" disabled={!items} onClick={(e) => openNew("job", e.currentTarget)}>
            <Plus size={16} aria-hidden />
            งานจ้าง
          </Button>
          <Button variant="line" disabled={!items} onClick={(e) => openNew("income", e.currentTarget)}>
            <Plus size={16} aria-hidden />
            รายรับ
          </Button>
        </div>
        <p id="quick-hint" className="w-full px-1.5 text-sm text-ink-2">
          พิมพ์แล้วกด Enter เก็บเป็นไอเดียไว้ก่อน วันและรายละเอียดใส่ทีหลังได้
        </p>
      </Card>

      {p.loadError && !items && (
        <div className="mt-5">
          <Problem>โหลดแพลนเนอร์ไม่ได้ ({p.loadError})</Problem>
          <Button variant="line" size="sm" className="mt-3" onClick={p.reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      )}
      {p.loading && (
        <div aria-busy="true" aria-label="กำลังโหลด" className="mt-6 grid gap-4 md:gap-5">
          <Skeleton className="h-11 w-64 rounded-full" />
          <Skeleton className="h-30 rounded-3xl" />
          <Skeleton className="h-[26rem] rounded-3xl" />
        </div>
      )}

      {empty && (
        <Card aria-labelledby="empty-h" className="mt-4 grid grid-cols-[minmax(0,1fr)] items-center gap-x-8 gap-y-5 md:mt-5 @2xl:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 id="empty-h" className="text-xl font-semibold">
              แพลนเนอร์ยังว่างอยู่
            </h2>
            <p className="mt-1.5 max-w-[64ch] text-ink-2">ที่นี่เก็บคลิปที่คุณจะทำพร้อมขั้นตอนของแต่ละคลิป งานจ้างพร้อมวันส่ง และเงินที่ได้รับแล้วหรือยังรออยู่</p>
            <p className="mt-1 max-w-[64ch] text-ink-2">พิมพ์ไอเดียแรกในช่องด้านบน หรือใส่ตัวอย่าง 3 รายการดูก่อนก็ได้ ลบออกได้ทุกเมื่อ</p>
          </div>
          <Button variant="line" onClick={addSamples} busy={seeding} className="justify-self-start">
            ลองใส่ตัวอย่างให้ดู
          </Button>
        </Card>
      )}

      {items && !blank && (
        <>
          <div className="mb-4 mt-7 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
            <div className="max-sm:w-full">
              <MonthBar month={month} today={today} onMonth={setMonth} />
            </div>
            <div data-views className="max-sm:w-full">
              <Segmented
                size="sm"
                label="มุมมอง"
                options={VIEWS}
                // a figure is being looked into: no view is picked, and pressing any of them goes back to it
                value={filter ? ("" as View) : view}
                onChange={(v) => {
                  setView(v);
                  setFilter(null);
                }}
                className="max-sm:flex [&>button]:!min-h-10 pointer-coarse:[&>button]:!min-h-11"
              />
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
            <MonthSummary month={month} today={today} sum={sum} filter={filter} onFilter={setFilter} />

            {sampleRows.length > 0 && (
              <p className="px-1 text-sm text-ink-2">
                มีรายการตัวอย่าง {sampleRows.length} รายการ และตัวเลขด้านบนนับรวมอยู่ด้วย{" "}
                <button type="button" onClick={() => p.remove(...sampleRows.map((i) => i.id))} className="-my-2 min-h-11 font-medium text-sky-deep hover:text-ink hover:underline">
                  ลบตัวอย่างออก
                </button>
              </p>
            )}

            {!filter && (view === "board" || view === "deals") && (
              <p className="-mb-1 px-1 text-sm text-ink-2">{view === "board" ? `งานของ${name} และที่ยังไม่ลงวัน` : `งานจ้างทุกเดือนที่ยังไม่จบ และที่จบใน${name}`}</p>
            )}

            <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5", beside && "@5xl:grid-cols-[minmax(0,1fr)_356px]")}>
              <div className="min-w-0">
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
              <Upcoming items={list} orders={orders} today={today} onOpen={openItem} />
            </div>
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

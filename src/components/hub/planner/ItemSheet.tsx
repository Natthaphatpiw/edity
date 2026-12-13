"use client";

/**
 * One planner item, opened: a side panel on a wide screen, a full-height sheet on a phone.
 * An existing item saves itself as it is changed and says so; only a brand-new item has a button.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { DEAL_TYPES, PLATFORMS, type CrmStage, type DealType, type PayStatus, type PlannerCheck, type PlannerItem, type PlannerKind, type PlannerStatus, type Platform } from "@/lib/api/types";
import { PAY_STATUS, PLANNER_KIND } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { areaClass, Chips, Field, inputClass, NumberInput, SaveNote } from "@/components/workspace/form";
import { daysBetween, KIND_OPTIONS, STATUS_OPTIONS } from "./shared";
import { stageOf, STAGE_OPTIONS } from "./DealBoard";
import { ScriptStudio } from "./ScriptStudio";
import { newId, type ItemPatch, type NewItem, type Planner } from "./usePlanner";

/* ---------------- the form's own copy of an item: every field as the input holds it ---------------- */
type Draft = {
  kind: PlannerKind;
  title: string;
  status: PlannerStatus;
  date: string;
  time: string;
  platforms: Platform[];
  brand: string;
  dealType: DealType | "";
  amount: string;
  pay: PayStatus;
  notes: string;
  checklist: PlannerCheck[];
  draftUrl: string;
  postUrl: string;
  views: string;
  gmv: string;
  crmStage: CrmStage | "";
  clientContact: string;
};
type Key = keyof Draft;

const draftOf = (it: PlannerItem): Draft => ({
  kind: it.kind,
  title: it.title,
  status: it.status,
  date: it.date ?? "",
  time: it.time ?? "",
  platforms: it.platforms,
  brand: it.brand,
  dealType: it.dealType ?? "",
  amount: it.amount ? String(it.amount) : "",
  pay: it.pay,
  notes: it.notes,
  checklist: it.checklist,
  draftUrl: it.draftUrl ?? "",
  postUrl: it.postUrl ?? "",
  views: it.views === undefined ? "" : String(it.views),
  gmv: it.gmv === undefined ? "" : String(it.gmv),
  crmStage: it.kind === "job" ? stageOf(it) : "",
  clientContact: it.clientContact ?? "",
});

const blankDraft = (kind: PlannerKind, today: string, date?: string): Draft => ({
  kind,
  title: "",
  status: kind === "income" ? "posted" : "idea",
  date: date ?? (kind === "income" ? today : ""),
  time: "",
  platforms: [],
  brand: "",
  dealType: "",
  amount: "",
  pay: kind === "income" ? "paid" : "none",
  notes: "",
  checklist: [],
  draftUrl: "",
  postUrl: "",
  views: "",
  gmv: "",
  crmStage: kind === "job" ? "lead" : "",
  clientContact: "",
});

/** the same two money rules the server applies, so the form never shows a state it will not keep */
function settle(d: Draft): Draft {
  if (!d.date && d.time) d = { ...d, time: "" };
  const amount = Number(d.amount || 0);
  if (amount > 0 && d.pay === "none") return { ...d, pay: "waiting" };
  if (amount === 0 && d.kind !== "income" && d.pay !== "none") return { ...d, pay: "none" };
  return d;
}

/** "" → nothing; a link without its scheme gets https://; anything that is not a link → false */
function cleanUrl(s: string): string | null | false {
  const t = s.trim();
  if (!t) return null;
  const u = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    return new URL(u).hostname.includes(".") ? u : false;
  } catch {
    return false;
  }
}

const SKIP = Symbol("skip");
/** what the API should get for one field; SKIP when the field cannot be saved as it stands */
function valueOf(d: Draft, k: Key): unknown {
  switch (k) {
    case "title":
      return d.title.trim() || SKIP;
    case "date":
    case "time":
    case "dealType":
    case "crmStage":
      return d[k] || null;
    case "amount":
      return Number(d.amount || 0);
    case "views":
    case "gmv":
      return d[k] === "" ? null : Number(d[k]);
    case "draftUrl":
    case "postUrl": {
      const u = cleanUrl(d[k]);
      return u === false ? SKIP : u;
    }
    case "brand":
    case "clientContact":
      return d[k].trim();
    case "checklist":
      return d.checklist.filter((c) => c.text.trim()).map((c) => ({ ...c, text: c.text.trim() }));
    default:
      return d[k];
  }
}
function patchOf(d: Draft, keys: Iterable<Key>): ItemPatch {
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const v = valueOf(d, k);
    if (v !== SKIP) out[k] = v;
  }
  return out as ItemPatch;
}
/** a new item: only what was filled in is sent */
function newItemOf(d: Draft): NewItem {
  const all = patchOf(d, Object.keys(d) as Key[]) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(all)) {
    if (v === null || v === "" || (Array.isArray(v) && !v.length)) continue;
    out[k] = v;
  }
  return out as NewItem;
}

/* ---------------- ready-made checklists ---------------- */
export const TEMPLATES: { key: string; label: string; steps: string[] }[] = [
  { key: "review", label: "รีวิวสินค้า", steps: ["รับของ", "ลองใช้", "เขียนสคริปต์", "ถ่าย", "ตัดต่อ", "ส่งร่าง", "โพสต์และแนบลิงก์"] },
  {
    key: "affiliate",
    label: "คลิป affiliate ปักตะกร้า",
    steps: ["เลือกสินค้าและขอลิงก์ปักตะกร้า", "ลองใช้จริง จดจุดที่อยากบอกต่อ", "เขียนสคริปต์ 3 วินาทีแรก", "ถ่าย", "ตัดต่อ ใส่ราคาและโปรโมชัน", "โพสต์พร้อมปักตะกร้า", "ดูยอดคลิกและค่าคอมมิชชันหลัง 7 วัน"],
  },
  {
    key: "live",
    label: "ไลฟ์ขายของ",
    steps: ["นัดวันเวลา แจ้งผู้ติดตามล่วงหน้า", "เตรียมสินค้าและเช็กสต็อก", "ตั้งราคาและโค้ดส่วนลดในไลฟ์", "จัดมุมไลฟ์ ไฟ และไมค์", "ซ้อมลำดับการขาย", "ไลฟ์", "สรุปยอดและตอบคอมเมนต์ที่ค้าง"],
  },
];

/* ---------------- the panel itself ---------------- */
function Sheet({
  heading,
  note,
  onClose,
  children,
  footer,
  keep,
}: {
  heading: string;
  note?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** something typed here would be lost: a stray click outside must not close the sheet */
  keep?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const hid = useId();
  // a modal <dialog>: the browser keeps focus inside it and makes the page behind inert
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>("[data-first]")?.focus();
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = was;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={hid}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !keep) onClose();
      }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none flex-col border-0 bg-white p-0 text-ink shadow-lift transition-[translate,opacity] duration-300 ease-out-expo backdrop:bg-ink/25 open:flex motion-reduce:transition-none sm:w-[460px] sm:border-l sm:border-line starting:open:translate-x-8 starting:open:opacity-0"
    >
      <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-line-2 pl-5 pr-3">
        <h2 id={hid} className="truncate text-[1.1rem] font-bold">
          {heading}
        </h2>
        <span className="ml-auto shrink-0">{note}</span>
        <button type="button" onClick={onClose} aria-label="ปิด" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-n-100 hover:text-ink">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-5">{children}</div>
      {footer && <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line-2 px-5 py-3">{footer}</footer>}
    </dialog>
  );
}

/** a labelled group of buttons or rows (a <label> may only wrap one control) */
function Block({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <p className="text-[14px] font-semibold">{label}</p>
      {hint && <p className="mt-0.5 text-[13px] leading-snug text-ink-2">{hint}</p>}
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function LateLine({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 flex items-start gap-1.5 text-[13.5px] leading-snug text-bad">
      <Mark kind="strike" className="mt-[2px] h-4 w-4" />
      {children}
    </p>
  );
}

const PAY_OPTIONS = [
  ["waiting", PAY_STATUS.waiting],
  ["paid", PAY_STATUS.paid],
] as const;
const PLATFORM_OPTIONS = (Object.entries(PLATFORMS) as [Platform, string][]).map(([k, v]) => [k, v] as const);
const DATE_HINT: Record<PlannerKind, string> = { content: "วันที่ตั้งใจจะโพสต์", job: "วันส่งงานหรือวันโพสต์ที่ตกลงกับนายจ้าง", income: "วันที่ได้รับ หรือวันที่นัดจ่าย" };

/* ---------------- the fields, shared by a new item and an existing one ---------------- */
function Fields({
  d,
  set,
  commit,
  today,
  isNew,
  template,
  onTemplate,
  history,
}: {
  d: Draft;
  /** change a field; `now` saves at once instead of waiting for a pause in typing */
  set: <K extends Key>(key: K, value: Draft[K], now?: boolean) => void;
  /** the field lost focus: save what is waiting */
  commit: () => void;
  today: string;
  isNew: boolean;
  template?: string | null;
  onTemplate?: (key: string) => void;
  /** what is known of this client from earlier jobs */
  history?: ReactNode;
}) {
  const [step, setStep] = useState("");
  const work = d.kind !== "income";
  const money = d.kind !== "content";
  const amount = Number(d.amount || 0);
  const late = d.date && d.date < today ? daysBetween(d.date, today) : 0;
  const done = d.checklist.filter((c) => c.done).length;
  const badLink = (k: "draftUrl" | "postUrl") => (cleanUrl(d[k]) === false ? "ลิงก์นี้ยังไม่ถูก ลองวางลิงก์เต็มที่ขึ้นต้นด้วย https://" : null);
  /** after leaving a link field, show it the way it is saved */
  const tidyLink = (k: "draftUrl" | "postUrl") => {
    const u = cleanUrl(d[k]);
    if (typeof u === "string" && u !== d[k]) set(k, u, true);
    else commit();
  };

  const addStep = () => {
    const text = step.trim().slice(0, 160);
    if (!text || d.checklist.length >= 30) return;
    set("checklist", [...d.checklist, { id: newId("c"), text, done: false }], true);
    setStep("");
  };

  return (
    <div className="grid gap-5">
      {isNew && work && onTemplate && (
        <Block label="เริ่มจากแม่แบบ" hint="ใส่ขั้นตอนของงานแบบนี้ให้ในเช็กลิสต์ แก้หรือลบทีหลังได้">
          <div role="group" aria-label="แม่แบบ" className="flex flex-wrap gap-1.5">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={template === t.key}
                onClick={() => onTemplate(t.key)}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-[14px] transition-colors",
                  template === t.key ? "border-ink bg-ink font-medium text-white" : "border-line bg-white text-ink-2 hover:border-n-400 hover:text-ink",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </Block>
      )}

      <Block label="ประเภท">
        <Chips label="ประเภท" single options={KIND_OPTIONS} value={[d.kind]} onChange={(v) => set("kind", v[0], true)} />
      </Block>

      <Field label={d.kind === "income" ? "รายรับจากอะไร" : "ชื่อคลิปหรืองาน"} error={!isNew && !d.title.trim() ? "ต้องมีชื่อ จึงจะบันทึกได้" : null} count={`${d.title.length}/120`}>
        <input
          data-first={isNew ? "" : undefined}
          value={d.title}
          onChange={(e) => set("title", e.target.value.slice(0, 120))}
          onBlur={commit}
          maxLength={120}
          placeholder={d.kind === "income" ? "เช่น ค่าคอมมิชชันเดือนนี้" : d.kind === "job" ? "เช่น รีวิวเซรั่มให้แบรนด์" : "เช่น 5 ของใช้ที่ซื้อซ้ำ"}
          className={inputClass}
        />
      </Field>

      {work && (
        <Block label="ถึงขั้นไหนแล้ว">
          <Chips label="สถานะ" single options={STATUS_OPTIONS} value={[d.status]} onChange={(v) => set("status", v[0], true)} />
        </Block>
      )}

      <div>
        <div className={cn("grid gap-3", work && "grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]")}>
          <Field label="วันที่">
            <input type="date" value={d.date} onChange={(e) => set("date", e.target.value, true)} className={cn(inputClass, "tnum")} />
          </Field>
          {work && (
            <Field label="เวลา" optional>
              <input type="time" value={d.time} disabled={!d.date} onChange={(e) => set("time", e.target.value, true)} className={cn(inputClass, "tnum")} />
            </Field>
          )}
        </div>
        <p className="mt-1.5 text-[13px] leading-snug text-ink-2">
          {DATE_HINT[d.kind]}
          {d.date && (
            <>
              {" · "}
              <button type="button" onClick={() => set("date", "", true)} className="underline hover:text-ink">
                เอาวันออก
              </button>
            </>
          )}
        </p>
        {work && late > 0 && d.status !== "posted" && <LateLine>เลยวันที่ตั้งไว้ {late} วัน ยังไม่ได้โพสต์</LateLine>}
      </div>

      {work && (
        <Block label="ลงที่ไหน">
          <Chips
            label="แพลตฟอร์ม"
            options={PLATFORM_OPTIONS}
            value={d.platforms}
            onChange={(v) => set("platforms", v, true)}
            render={(k, text) => (
              <>
                <PlatformIcon p={k} size={15} />
                {text}
              </>
            )}
          />
        </Block>
      )}

      {money && (
        <>
          <Field label={d.kind === "income" ? "ได้จากใคร" : "แบรนด์หรือนายจ้าง"} optional>
            <input value={d.brand} onChange={(e) => set("brand", e.target.value.slice(0, 60))} onBlur={commit} maxLength={60} className={inputClass} />
          </Field>
          {d.kind === "job" && history}
          {d.kind === "job" && (
            <>
              <Field label="ติดต่อทางไหน" optional>
                <input value={d.clientContact} onChange={(e) => set("clientContact", e.target.value.slice(0, 120))} onBlur={commit} maxLength={120} placeholder="เช่น LINE หรือเบอร์ของคนที่คุยด้วย" className={inputClass} />
              </Field>
              <Field label="ดีลถึงขั้นไหน">
                <select value={d.crmStage || "lead"} onChange={(e) => set("crmStage", e.target.value as CrmStage, true)} className={inputClass}>
                  {STAGE_OPTIONS.map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          <Field label="รูปแบบค่าตอบแทน" optional>
            <select value={d.dealType} onChange={(e) => set("dealType", e.target.value as DealType | "", true)} className={inputClass}>
              <option value="">ไม่ระบุ</option>
              {(Object.entries(DEAL_TYPES) as [DealType, string][]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <div>
            <Field label="จำนวนเงิน" hint={d.kind === "job" ? "ถ้าเป็นสินค้าแลกรีวิว เว้นว่างไว้ได้" : undefined}>
              <span className="block" onBlur={commit}>
                <NumberInput value={d.amount} onChange={(v) => set("amount", v)} suffix="บาท" placeholder="0" />
              </span>
            </Field>
            {amount > 0 && (
              <div className="mt-3">
                <Chips label="การรับเงิน" single options={PAY_OPTIONS} value={d.pay === "paid" ? ["paid"] : ["waiting"]} onChange={(v) => set("pay", v[0], true)} />
              </div>
            )}
            {amount > 0 && d.pay === "waiting" && late > 0 && <LateLine>เลยวันที่ตั้งไว้ {late} วัน ยังไม่ได้รับเงิน</LateLine>}
          </div>
        </>
      )}

      {work && (
        <Block label="เช็กลิสต์" hint={d.checklist.length ? `ทำแล้ว ${done} จาก ${d.checklist.length} ขั้น` : "แตกงานเป็นขั้นเล็กๆ แล้วติ๊กทีละขั้น"}>
          {d.checklist.length > 0 && (
            <ul className="mb-2 grid gap-0.5">
              {d.checklist.map((c, i) => (
                <li key={c.id} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={c.done}
                    onChange={(e) => set("checklist", d.checklist.map((x) => (x.id === c.id ? { ...x, done: e.target.checked } : x)), true)}
                    aria-label={`ทำแล้ว: ${c.text}`}
                    className="h-[18px] w-[18px] shrink-0 accent-ink"
                  />
                  <input
                    value={c.text}
                    onChange={(e) => set("checklist", d.checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value.slice(0, 160) } : x)))}
                    onBlur={() => (c.text.trim() ? commit() : set("checklist", d.checklist.filter((x) => x.id !== c.id), true))}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      e.currentTarget.blur();
                    }}
                    aria-label={`ขั้นที่ ${i + 1}`}
                    className={cn("h-9 min-w-0 flex-1 rounded-[8px] border border-transparent bg-transparent px-2 text-[14.5px] outline-none transition-colors hover:border-line focus:border-sky-deep", c.done && "text-ink-2 line-through")}
                  />
                  <button
                    type="button"
                    onClick={() => set("checklist", d.checklist.filter((x) => x.id !== c.id), true)}
                    aria-label={`ลบขั้น: ${c.text}`}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-n-100 hover:text-bad"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {d.checklist.length < 30 ? (
            <div className="flex gap-2">
              <input
                value={step}
                onChange={(e) => setStep(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  addStep();
                }}
                maxLength={160}
                placeholder="เพิ่มขั้นตอน…"
                aria-label="เพิ่มขั้นตอน"
                className={cn(inputClass, "h-10")}
              />
              <Button variant="line" size="sm" className="h-10" onClick={addStep} disabled={!step.trim()}>
                <Plus className="h-4 w-4" aria-hidden />
                เพิ่ม
              </Button>
            </div>
          ) : (
            <p className="text-[13px] text-ink-2">ครบ 30 ขั้นแล้ว</p>
          )}
        </Block>
      )}

      <Field label="โน้ต" optional count={d.notes.length > 3600 ? `${d.notes.length}/4000` : undefined}>
        <textarea value={d.notes} onChange={(e) => set("notes", e.target.value.slice(0, 4000))} onBlur={commit} rows={4} placeholder={work ? "บรีฟ มุมที่อยากเล่า ของที่ต้องเตรียม" : "เลขอ้างอิง หรือสิ่งที่อยากจำไว้"} className={areaClass} />
      </Field>

      {work && (
        <>
          <Field label="ลิงก์ร่าง" optional hint="ไฟล์หรือคลิปที่ส่งให้ตรวจก่อนโพสต์" error={badLink("draftUrl")}>
            <input value={d.draftUrl} onChange={(e) => set("draftUrl", e.target.value)} onBlur={() => tidyLink("draftUrl")} inputMode="url" placeholder="https://" className={inputClass} />
          </Field>
          <Field label="ลิงก์โพสต์" optional error={badLink("postUrl")}>
            <input value={d.postUrl} onChange={(e) => set("postUrl", e.target.value)} onBlur={() => tidyLink("postUrl")} inputMode="url" placeholder="https://" className={inputClass} />
          </Field>
          {(d.status === "posted" || d.views !== "" || d.gmv !== "") && (
            <div className="grid grid-cols-2 gap-3" onBlur={commit}>
              <Field label="ยอดวิว" optional hint="ใช้คิดค่าเฉลี่ยในมีเดียคิท">
                <NumberInput value={d.views} onChange={(v) => set("views", v)} suffix="วิว" />
              </Field>
              <Field label="ยอดขายจากตะกร้า" optional hint="จดไว้ตอบแบรนด์">
                <NumberInput value={d.gmv} onChange={(v) => set("gmv", v)} suffix="บาท" />
              </Field>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- a brand-new item ---------------- */
export function NewSheet({ kind, date, today, planner, onClose }: { kind: PlannerKind; date?: string; today: string; planner: Pick<Planner, "create">; onClose: () => void }) {
  const [d, setD] = useState<Draft>(() => blankDraft(kind, today, date));
  const [template, setTemplate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fid = useId();

  const set = <K extends Key>(key: K, value: Draft[K]) =>
    setD((cur) => {
      const next = { ...cur, [key]: value };
      if (key === "kind" && value !== cur.kind) {
        // moving to or from income: start from that kind's usual state
        if (value === "income") Object.assign(next, { status: "posted", date: cur.date || today, pay: cur.pay === "none" ? "paid" : cur.pay });
        else if (cur.kind === "income") Object.assign(next, { status: "idea" });
      }
      return settle(next);
    });

  // a template fills the checklist; steps typed by hand stay, after the template's
  const pickTemplate = (key: string) => {
    const t = TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    const off = template === key;
    setTemplate(off ? null : key);
    setD((cur) => {
      const own = cur.checklist.filter((c) => !c.id.startsWith("t_"));
      const steps = off ? [] : t.steps.map((text, i) => ({ id: `t_${key}_${i}`, text, done: false }));
      return { ...cur, checklist: [...steps, ...own], title: cur.title.trim() || off ? cur.title : t.label };
    });
  };

  const linkBad = cleanUrl(d.draftUrl) === false || cleanUrl(d.postUrl) === false;
  const submit = async () => {
    if (busy) return;
    if (!d.title.trim()) return setError("ใส่ชื่อก่อน จึงจะเพิ่มได้");
    if (linkBad) return setError("มีลิงก์ที่ยังไม่ถูก แก้หรือลบออกก่อน");
    setBusy(true);
    setError(null);
    const r = await planner.create(newItemOf(d), { quiet: true });
    if (r.ok) return onClose();
    setBusy(false);
    setError(`เพิ่มไม่สำเร็จ: ${r.error}`);
  };

  return (
    <Sheet
      heading={`เพิ่ม${PLANNER_KIND[d.kind]}`}
      onClose={onClose}
      keep={!!(d.title.trim() || d.notes.trim() || d.brand.trim() || d.amount || d.checklist.length)}
      footer={
        <>
          <Button type="submit" form={fid} disabled={busy}>
            {busy ? "กำลังเพิ่ม…" : "เพิ่มรายการ"}
          </Button>
          <Button variant="quiet" onClick={onClose}>
            ยกเลิก
          </Button>
          {error && (
            <p role="alert" className="w-full text-[14px] text-bad">
              {error}
            </p>
          )}
        </>
      }
    >
      <form
        id={fid}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Fields d={d} set={set} commit={() => undefined} today={today} isNew template={template} onTemplate={pickTemplate} />
      </form>
    </Sheet>
  );
}

/* ---------------- an existing item: saves itself ---------------- */
/** earlier work with the same client: how often, the last fee, and how fast they pay */
function ClientHistory({ brand, id, items }: { brand: string; id: string; items: PlannerItem[] }) {
  const name = brand.trim().toLowerCase();
  const past = name ? items.filter((i) => i.id !== id && i.kind === "job" && i.brand.trim().toLowerCase() === name) : [];
  if (!past.length) return null;
  const last = past.filter((i) => i.amount > 0).sort((a, b) => (b.date ?? b.createdAt).localeCompare(a.date ?? a.createdAt))[0];
  const waits = past.filter((i) => i.paidAt && i.postedAt).map((i) => Math.max(0, (Date.parse(i.paidAt!) - Date.parse(i.postedAt!)) / 86_400_000));
  const contact = past.find((i) => i.clientContact)?.clientContact;
  return (
    <p className="-mt-2 rounded-[12px] bg-n-50 px-3.5 py-2.5 text-[13.5px] leading-relaxed">
      เคยทำงานด้วยกัน {past.length} ครั้ง
      {last ? ` ล่าสุด ${baht(last.amount)}` : ""}
      {waits.length ? ` จ่ายเงินหลังโพสต์เฉลี่ย ${Math.round(waits.reduce((a, b) => a + b, 0) / waits.length)} วัน` : ""}
      {contact ? ` ติดต่อทาง ${contact}` : ""}
    </p>
  );
}

export function EditSheet({ item, items, today, planner, onClose }: { item: PlannerItem; items: PlannerItem[]; today: string; planner: Pick<Planner, "patch" | "remove">; onClose: () => void }) {
  const [d, setD] = useState<Draft>(() => draftOf(item));
  const [busy, setBusy] = useState(0);
  const [saved, setSaved] = useState(false);
  const [fail, setFail] = useState<{ error: string; keys: Key[] } | null>(null);
  const [asking, setAsking] = useState(false);
  const [script, setScript] = useState(false);

  // the newest draft and the fields not yet sent, read when the save actually goes out
  const draft = useRef(d);
  const dirty = useRef(new Set<Key>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { patch } = planner;
  const id = item.id;

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current.size) return;
    const keys = [...dirty.current];
    dirty.current.clear();
    const body = patchOf(draft.current, keys);
    if (!Object.keys(body).length) return;
    setBusy((n) => n + 1);
    void patch(id, body, { quiet: true }).then((r) => {
      setBusy((n) => n - 1);
      if (r.ok) {
        setSaved(true);
        setFail(null);
      } else setFail((f) => ({ error: r.error, keys: [...new Set([...(f?.keys ?? []), ...keys])] }));
    });
  }, [patch, id]);

  // closing the sheet sends whatever was still waiting for a pause
  useEffect(() => flush, [flush]);

  const set = <K extends Key>(key: K, value: Draft[K], now?: boolean) => {
    const next = settle({ ...draft.current, [key]: value });
    draft.current = next;
    setD(next);
    dirty.current.add(key);
    if (key === "date" && !value) dirty.current.add("time");
    if (timer.current) clearTimeout(timer.current);
    if (now) flush();
    else timer.current = setTimeout(flush, 700);
  };

  const retry = () => {
    fail?.keys.forEach((k) => dirty.current.add(k));
    flush();
  };

  return (
    <Sheet
      heading={PLANNER_KIND[d.kind]}
      onClose={onClose}
      note={
        busy === 0 && !fail && !saved ? (
          <span className="text-[13px] text-ink-2">แก้แล้วบันทึกให้เอง</span>
        ) : (
          <SaveNote state={busy > 0 ? "saving" : fail ? "error" : "saved"} error={fail ? "บันทึกไม่สำเร็จ" : null} />
        )
      }
    >
      {fail && busy === 0 && (
        <div role="alert" className="mb-5 rounded-[12px] border border-bad/30 bg-bad-tint px-3.5 py-3 text-[14px] text-bad">
          <p>ที่แก้ล่าสุดยังไม่ได้บันทึก ({fail.error})</p>
          <Button variant="danger" size="sm" className="mt-2" onClick={retry}>
            ลองบันทึกอีกครั้ง
          </Button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          flush();
        }}
      >
        {d.kind !== "income" && (
          <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[14px] bg-n-50 px-4 py-3">
            <p className="min-w-0 flex-1 text-[14.5px]">
              <span className="font-semibold">สคริปต์</span>
              <span className="block truncate text-[13.5px] text-ink-2">{item.scriptData?.hooks[0]?.text ?? "ยังไม่มีบทสำหรับคลิปนี้"}</span>
            </p>
            <Button variant="line" size="sm" onClick={() => (flush(), setScript(true))}>
              {item.scriptData ? "เปิดบท" : "ให้ Edity เขียน"}
            </Button>
          </div>
        )}
        <Fields d={d} set={set} commit={flush} today={today} isNew={false} history={<ClientHistory brand={d.brand} id={id} items={items} />} />
      </form>
      {script && (
        <ScriptStudio
          product={item.scriptData ? undefined : d.title}
          brief={d.notes.slice(0, 600)}
          script={item.scriptData}
          plannerId={id}
          saveLabel="เก็บบทไว้กับคลิปนี้"
          onSave={async (scriptData) => {
            // writing the words is a step of the clip: an idea moves on, a later step stays
            const r = await patch(id, { scriptData, ...(d.status === "idea" ? { status: "script" as const } : {}) }, { quiet: true });
            if (r.ok && d.status === "idea") {
              draft.current = { ...draft.current, status: "script" };
              setD(draft.current);
            }
            return r.ok ? undefined : r.error;
          }}
          onClose={() => setScript(false)}
        />
      )}

      <div className="mt-8 border-t border-line-2 pt-5">
        {asking ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full text-[14.5px]">ลบ “{item.title}” เลยไหม ลบแล้วกู้คืนไม่ได้</p>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                dirty.current.clear();
                onClose();
                void planner.remove(id);
              }}
            >
              ลบเลย
            </Button>
            <Button variant="quiet" size="sm" autoFocus onClick={() => setAsking(false)}>
              ไม่ลบ
            </Button>
          </div>
        ) : (
          <Button variant="quiet" size="sm" className="-ml-2" onClick={() => setAsking(true)}>
            <Trash2 className="h-4 w-4" aria-hidden />
            ลบรายการนี้
          </Button>
        )}
      </div>
    </Sheet>
  );
}

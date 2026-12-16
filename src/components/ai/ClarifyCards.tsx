"use client";

/**
 * What Edity asks before it cuts: zero-typing questions made for each video, one open at a time, the
 * others folded to a line that shows their answer (every question starts on the recommended one).
 *   - slider : continuous range bar with live threshold explanations & clickable stops
 *   - choice, toggle : option cards, the picked one with an ink edge and a tick
 *   - multi  : compact multi-select tag chips
 *   - choice with pictures (option.preview / previews): a tile grid, e.g. "which look" with samples
 * Questions and options may depend on another answer (showWhen); hidden ones are not sent.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Ban, Check, ChevronDown, Plus } from "lucide-react";
import type { ClarifyRequest, ConfirmProduct } from "@/lib/ai/pipeline-client";
import { typedAccents, typedAccentsLabel } from "@/lib/editor/accents";
import type { ClarifyAnswers, ClarifyCondition, ClarifyOption, ClarifyQuestion, ClarifySliderConfig, ClarifySliderZone } from "@/lib/ai/contracts";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, Tag } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { PageHead } from "@/components/ui/PageHead";
import { chipClass } from "@/components/ui/Pick";
import { SaveBar } from "@/components/ui/SaveBar";
import { Star } from "@/components/ui/Star";
import { inputClass } from "@/components/workspace/form";

interface Props {
  request: ClarifyRequest;
  /** both surfaces are light now; the chat still says so */
  theme?: "light";
  /** a page of its own in the studio: heading, questions, and the buttons beside them. Without it, one narrow card in the chat */
  page?: boolean;
  /** the page's way out */
  action?: ReactNode;
  onSubmit: (answers: ClarifyAnswers, extraNote?: string, customAnswers?: Record<string, string>, products?: ConfirmProduct[]) => void;
  onSkip: () => void;
}

const CUSTOM_ID = "__custom__";

const EMOJI_RE = /\p{Extended_Pictographic}\uFE0F?/gu;
function cleanCopy(text?: string) {
  return (text ?? "").replace(EMOJI_RE, "").replace(/\s{2,}/g, " ").trim();
}

function initialAnswers(questions: ClarifyQuestion[]): ClarifyAnswers {
  const out: ClarifyAnswers = {};
  for (const q of questions) {
    if (q.inputType === "slider" && q.slider) {
      out[q.id] = q.slider.defaultValue;
    } else if (q.inputType === "multi") {
      out[q.id] = (q.options ?? []).filter((o) => o.recommended).map((o) => o.id);
    } else {
      const opts = q.options ?? [];
      const rec = opts.find((o) => o.recommended) ?? opts[0];
      out[q.id] = rec ? [rec.id] : [];
    }
  }
  return out;
}

const first = (a: ClarifyAnswers[string] | undefined) => (Array.isArray(a) ? a[0] : undefined);

function holds(cond: ClarifyCondition | undefined, ans: ClarifyAnswers) {
  if (!cond) return true;
  const v = first(ans[cond.question]);
  if (cond.in && !(v && cond.in.includes(v))) return false;
  if (cond.notIn && v && cond.notIn.includes(v)) return false;
  return true;
}

const visibleOptions = (q: ClarifyQuestion, ans: ClarifyAnswers) => (q.options ?? []).filter((o) => holds(o.showWhen, ans));

/** keeps every single-choice answer on an option that is still offered (twice: conditions may chain) */
function normalize(questions: ClarifyQuestion[], ans: ClarifyAnswers): ClarifyAnswers {
  const out = { ...ans };
  for (let pass = 0; pass < 2; pass++) {
    for (const q of questions) {
      if (q.inputType !== "choice" && q.inputType !== "toggle") continue;
      const opts = visibleOptions(q, out);
      const cur = first(out[q.id]);
      if (cur === CUSTOM_ID) continue;
      if (cur && opts.some((o) => o.id === cur)) continue;
      const pick = opts.find((o) => o.recommended) ?? opts.find((o) => o.id !== "none") ?? opts[0];
      out[q.id] = pick ? [pick.id] : [];
    }
  }
  return out;
}

function previewOf(q: ClarifyQuestion, o: ClarifyOption, ans: ClarifyAnswers) {
  const by = q.previewFrom ? first(ans[q.previewFrom]) : undefined;
  return (by && o.previews?.[by]) || o.preview;
}

function activeZoneFor(slider: ClarifySliderConfig, value: number): ClarifySliderZone {
  const exact = slider.zones.find((z) => value >= z.min && value <= z.max);
  if (exact) return exact;
  let best = slider.zones[0];
  let bestDist = Infinity;
  for (const z of slider.zones) {
    const d = Math.min(Math.abs(value - z.min), Math.abs(value - z.max));
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

function zoneAnchor(slider: ClarifySliderConfig, zone: ClarifySliderZone, idx: number): number {
  if (idx === 0) return slider.min;
  if (idx === slider.zones.length - 1) return slider.max;
  if (slider.defaultValue >= zone.min && slider.defaultValue <= zone.max) return slider.defaultValue;
  const mid = (zone.min + zone.max) / 2;
  const snapped = Math.round((mid - slider.min) / slider.step) * slider.step + slider.min;
  return Math.max(zone.min, Math.min(zone.max, snapped));
}

export function ClarifyCards({ request, page, action, onSubmit, onSkip }: Props) {
  const { clarify, videoSummary } = request;
  const defaults = useMemo(() => initialAnswers(clarify.questions), [clarify.questions]);
  const [answers, setAnswers] = useState<ClarifyAnswers>(defaults);
  const [customTexts, setCustomTexts] = useState<Record<string, string>>({});
  const [customOpen, setCustomOpen] = useState<Record<string, boolean>>({});
  const [extraNote, setExtraNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [products, setProducts] = useState<ConfirmProduct[]>(() => request.products ?? []);
  const setProduct = (key: string, p: Partial<ConfirmProduct>) => setProducts((cur) => cur.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const selectSingle = (qId: string, optionId: string) => {
    setAnswers((cur) => ({ ...cur, [qId]: [optionId] }));
    if (optionId !== CUSTOM_ID) setCustomOpen((cur) => ({ ...cur, [qId]: false }));
  };

  const activateCustomSingle = (qId: string) => {
    setCustomOpen((cur) => ({ ...cur, [qId]: true }));
    setAnswers((cur) => ({ ...cur, [qId]: [CUSTOM_ID] }));
  };

  const toggleMulti = (qId: string, optionId: string) => {
    setAnswers((cur) => {
      const prev = Array.isArray(cur[qId]) ? cur[qId] : [];
      const exists = prev.includes(optionId);
      const next = exists ? prev.filter((x) => x !== optionId) : [...prev, optionId];
      return { ...cur, [qId]: next };
    });
  };

  const setSlider = (qId: string, value: number) => {
    setAnswers((cur) => ({ ...cur, [qId]: value }));
  };

  const effective = useMemo(() => normalize(clarify.questions, answers), [clarify.questions, answers]);
  const shown = clarify.questions.filter((q) => holds(q.showWhen, effective));
  const submit = () => {
    const out: ClarifyAnswers = {};
    const custom: Record<string, string> = {};
    for (const q of shown) {
      const val = effective[q.id];
      const typed = (customTexts[q.id] ?? "").trim();
      const isSingleCustom = Array.isArray(val) && val[0] === CUSTOM_ID;
      if (isSingleCustom) {
        if (typed) {
          out[q.id] = [CUSTOM_ID];
          custom[q.id] = typed;
        } else {
          // empty custom field: fall back to the recommended option
          const opts = visibleOptions(q, effective);
          const rec = opts.find((o) => o.recommended) ?? opts[0];
          if (rec) out[q.id] = [rec.id];
        }
      } else {
        if (val !== undefined) out[q.id] = val;
        if (q.inputType === "multi" && typed) custom[q.id] = typed;
      }
    }
    onSubmit(out, extraNote, Object.keys(custom).length ? custom : undefined, products.length ? products : undefined);
  };
  const onlyProducts = !clarify.questions.length && products.length > 0;
  const introText = cleanCopy(clarify.intro) || "ปรับแต่งสไตล์ที่ต้องการแล้วกดเริ่มได้เลย";
  const summaryText = cleanCopy(videoSummary);

  // one question is open, the others wait as lines that already say their answer
  const [openId, setOpenId] = useState<string | null>(clarify.questions[0]?.id ?? null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const at = Math.max(0, shown.findIndex((q) => q.id === openId));
  const list = useRef<HTMLOListElement>(null);
  const openQuestion = (id: string | null) => {
    if (openId) setSeen((cur) => new Set(cur).add(openId));
    setOpenId(id);
    // the lines above fold away: keep the question that was asked for in view
    if (id) requestAnimationFrame(() => list.current?.querySelector(`[data-q="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }));
  };

  const answerOf = (q: ClarifyQuestion): string => {
    const val = effective[q.id];
    const typed = (customTexts[q.id] ?? "").trim();
    if (q.inputType === "slider" && q.slider) {
      const v = typeof val === "number" ? val : q.slider.defaultValue;
      return `${v}${q.slider.unit} ${cleanCopy(activeZoneFor(q.slider, v).label)}`;
    }
    if (first(val) === CUSTOM_ID && typed) return typed;
    const ids = Array.isArray(val) ? val : [];
    const names = visibleOptions(q, effective)
      .filter((o) => ids.includes(o.id))
      .map((o) => cleanCopy(o.label));
    // an empty custom answer is sent as the recommended one
    if (first(val) === CUSTOM_ID) names.push(cleanCopy((visibleOptions(q, effective).find((o) => o.recommended) ?? visibleOptions(q, effective)[0])?.label));
    if (q.inputType === "multi" && typed) names.push(typed);
    return names.join(", ") || "ไม่เลือก";
  };

  const control = (q: ClarifyQuestion) => {
    if (q.inputType === "slider" && q.slider) return <SliderControl slider={q.slider} value={typeof answers[q.id] === "number" ? (answers[q.id] as number) : q.slider.defaultValue} onChange={(v) => setSlider(q.id, v)} />;
    if (q.inputType === "multi")
      return (
        <>
          <MultiControl options={q.options ?? []} selected={Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : []} onToggle={(id) => toggleMulti(q.id, id)} />
          <CustomAnswerBox
            mode="multi"
            active={!!customOpen[q.id] || !!(customTexts[q.id] ?? "").trim()}
            value={customTexts[q.id] ?? ""}
            onActivate={() => setCustomOpen((cur) => ({ ...cur, [q.id]: !cur[q.id] }))}
            onChange={(v) => setCustomTexts((cur) => ({ ...cur, [q.id]: v }))}
          />
        </>
      );
    const options = visibleOptions(q, effective);
    const selected = Array.isArray(effective[q.id]) ? (effective[q.id] as string[]) : [];
    const select = (id: string) => selectSingle(q.id, id);
    return (
      <>
        {(q.inputType === "choice" || !q.inputType) && options.some((o) => o.preview || o.previews) ? (
          <TileControl label={cleanCopy(q.question)} options={options} pictureOf={(o) => previewOf(q, o, effective)} selected={selected} page={page} onSelect={select} />
        ) : (
          <ChoiceControl label={cleanCopy(q.question)} options={options} selected={selected} page={page} onSelect={select} />
        )}
        <CustomAnswerBox
          mode="single"
          active={first(effective[q.id]) === CUSTOM_ID || !!customOpen[q.id]}
          value={customTexts[q.id] ?? ""}
          onActivate={() => activateCustomSingle(q.id)}
          onChange={(v) => {
            setCustomTexts((cur) => ({ ...cur, [q.id]: v }));
            if (v.trim() && first(effective[q.id]) !== CUSTOM_ID) activateCustomSingle(q.id);
          }}
        />
      </>
    );
  };

  const title = onlyProducts ? "ตรวจชื่อสินค้าก่อนตัด" : `ขอถามก่อนตัด ${shown.length} ข้อ`;
  const sub = onlyProducts ? "ชื่อเหล่านี้จะขึ้นบนคลิป แก้ให้ถูกก่อนได้เลย ถ้าถูกแล้วกดเริ่มตัดต่อ" : introText;

  const questions = shown.length > 0 && (
    <>
      <div className="flex items-center gap-3">
        <p className="tnum shrink-0 text-sm text-ink-2" role="status">
          {openId ? `ข้อ ${at + 1} จาก ${shown.length}` : `${shown.length} ข้อ`}
        </p>
        <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-n-100">
          <div className="h-full origin-left rounded-full bg-ink transition-transform duration-300" style={{ transform: `scaleX(${openId ? (at + 1) / shown.length : 1})` }} />
        </div>
      </div>
      <ol ref={list} className="mt-2 divide-y divide-line-2">
        {shown.map((q, i) => {
          const open = q.id === openId;
          const panel = `q-${q.id}`;
          return (
            <li key={q.id} data-q={q.id} className="scroll-my-32">
              <h3>
                <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => openQuestion(open ? null : q.id)} className={cn("group flex min-h-14 w-full items-center gap-3 text-left", open ? "pb-2 pt-4" : "py-3")}>
                  <span
                    aria-hidden
                    className={cn("tnum grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium", open ? "bg-ink text-white" : seen.has(q.id) ? "bg-note-sky text-sky-ink" : "bg-n-100 text-n-700", open && "self-start")}
                  >
                    {!open && seen.has(q.id) ? <Check size={14} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block", open ? cn("font-semibold", page ? "text-xl" : "text-lg") : "font-medium")}>{cleanCopy(q.question)}</span>
                    {!open && <span className="mt-0.5 line-clamp-1 block text-sm text-ink-2">{answerOf(q)}</span>}
                  </span>
                  {q.inputType === "multi" && open && <Tag className="mt-0.5 self-start">เลือกได้หลายข้อ</Tag>}
                  {!open && <ChevronDown size={18} aria-hidden className="shrink-0 text-n-400 transition-colors group-hover:text-ink" />}
                </button>
              </h3>
              <div id={panel} hidden={!open} className={cn("pb-5", page && "sm:pl-10")}>
                {q.hint && <p className="text-sm text-ink-2">{cleanCopy(q.hint)}</p>}
                {open && control(q)}
                {i < shown.length - 1 && (
                  <div className="mt-4">
                    <Button variant="line" size={page ? "md" : "sm"} onClick={() => openQuestion(shown[i + 1].id)}>
                      ข้อต่อไป
                    </Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );

  const note = !showNote ? (
    <Button variant="quiet" size="sm" onClick={() => setShowNote(true)} className="-ml-3 !px-3">
      <Plus size={16} aria-hidden /> เพิ่มหมายเหตุเพิ่มเติม (ไม่บังคับ)
    </Button>
  ) : (
    <input
      type="text"
      value={extraNote}
      onChange={(e) => setExtraNote(e.target.value)}
      aria-label="หมายเหตุเพิ่มเติม"
      placeholder="เช่น เน้นคำว่าราคาหลักร้อยให้ชัด หรือไม่ต้องใส่เพลงเลย"
      className={inputClass}
      autoFocus
    />
  );

  if (!page)
    return (
      <section aria-label={title} className="card w-full !rounded-3xl !p-4 text-left">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-0.5 text-sm text-ink-2">{sub}</p>
        {summaryText && <p className="mb-4 mt-3 rounded-2xl bg-n-100 px-4 py-3 text-sm text-ink-2">{summaryText}</p>}
        <div className="mt-3">{questions}</div>
        {products.length > 0 && <ProductConfirm products={products} onChange={setProduct} className={shown.length ? "border-t border-line-2 pt-4" : "mt-3"} />}
        <div className="mt-2 border-t border-line-2 pt-2">{note}</div>
        <div className="mt-3 grid gap-2">
          <Button onClick={submit}>ยืนยันและเริ่มตัดต่อ</Button>
          <Button variant="quiet" onClick={onSkip}>
            ข้าม ใช้ค่าแนะนำ
          </Button>
        </div>
      </section>
    );

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex items-end justify-between gap-3 px-1 sm:px-2">
          <PageHead title={title} sub={sub} className="min-w-0 flex-1" />
          <Star size={96} className="-mb-1 lg:hidden short:hidden" />
        </div>
        {/* same place as on the page before: น้อง Edity stands on the summary and asks */}
        <div className="-mb-5 hidden items-end justify-end overflow-hidden pr-3 lg:flex short:hidden">
          <Star size={184} className="-mb-13" />
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 md:gap-5">
          {questions && <Card aria-label="คำถาม">{questions}</Card>}
          {products.length > 0 && (
            <Card aria-label="ชื่อสินค้า">
              <ProductConfirm products={products} onChange={setProduct} />
            </Card>
          )}
        </div>

        <aside aria-label="ก่อนเริ่มตัด" className="min-w-0 self-start lg:sticky lg:top-28 low:static">
          <div className="card">
            {summaryText && (
              <>
                <p className="text-sm font-medium">คลิปของคุณ</p>
                <p className="mt-1 text-sm text-ink-2">{summaryText}</p>
              </>
            )}
            <div className={cn(summaryText && "mt-3 border-t border-line-2 pt-2")}>{note}</div>
            <div className="mt-3 grid gap-2.5">
              <Button size="lg" onClick={submit} className="max-lg:hidden">
                ยืนยันและเริ่มตัดต่อ
              </Button>
              <Button size="lg" variant="line" onClick={onSkip}>
                ข้าม ใช้ค่าแนะนำ
              </Button>
              {action}
            </div>
          </div>
        </aside>
      </div>
      <SaveBar className="mt-4 justify-between !flex-nowrap lg:hidden">
        {openId && shown.length > 0 && <p className="tnum pl-2 text-sm text-ink-2">{`ข้อ ${at + 1} จาก ${shown.length}`}</p>}
        <Button size="lg" onClick={submit} className={openId && shown.length ? undefined : "grow"}>
          ยืนยันและเริ่มตัดต่อ
        </Button>
      </SaveBar>
    </div>
  );
}

/** the option most clips take */
const Recommended = () => <span className="shrink-0 rounded-full bg-note-sky px-2 py-0.5 text-xs font-medium text-sky-ink">แนะนำ</span>;

/** the round tick of a picked option */
const Tick = ({ className }: { className?: string }) => (
  <span aria-hidden className={cn("grid size-5.5 shrink-0 place-items-center rounded-full bg-ink text-white", className)}>
    <Check size={13} strokeWidth={3} />
  </span>
);

/* ---------------- 0. The products the reader named: brand and name go on screen, so they are checked first ---------------- */
function ProductConfirm({ products, onChange, className }: { products: ConfirmProduct[]; onChange: (key: string, p: Partial<ConfirmProduct>) => void; className?: string }) {
  const at = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  return (
    <section className={cn("@container", className)}>
      <h3 className="text-lg font-semibold">ชื่อสินค้าที่ AI อ่านได้</h3>
      <p className="mt-0.5 text-sm text-ink-2">แก้ชื่อแบรนด์ ชื่อรุ่น หรือเบอร์สีให้ตรงกับของจริง ชื่อที่นี่คือชื่อที่จะขึ้นบนคลิป</p>
      <ul className="mt-1 divide-y divide-line-2">
        {products.map((p) => (
          <li key={p.key} className="grid grid-cols-[minmax(0,1fr)] gap-2 py-3 last:pb-0 @lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] @lg:items-center">
            <label className="sr-only" htmlFor={`brand-${p.key}`}>
              แบรนด์
            </label>
            <input id={`brand-${p.key}`} value={p.brand} placeholder="แบรนด์" onChange={(e) => onChange(p.key, { brand: e.target.value.normalize("NFC") })} className={inputClass} />
            <label className="sr-only" htmlFor={`name-${p.key}`}>
              ชื่อรุ่นและเบอร์สี
            </label>
            <input id={`name-${p.key}`} value={p.name} placeholder="ชื่อรุ่น เบอร์สี" onChange={(e) => onChange(p.key, { name: e.target.value.normalize("NFC") })} className={inputClass} />
            <span className="tnum text-sm text-ink-2">นาที {at(p.at)}</span>
            <AccentFix brand={p.brand} name={p.name} onFix={(fix) => onChange(p.key, fix)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** a name typed as "Cle' de Peau" on a Thai keyboard: one tap puts the mark on the letter */
function AccentFix({ brand, name, onFix }: { brand: string; name: string; onFix: (p: { brand: string; name: string }) => void }) {
  const b = typedAccents(brand);
  const n = typedAccents(name);
  const pairs = [...b.pairs, ...n.pairs];
  if (!pairs.length) return null;
  return (
    <Button size="sm" variant="line" onClick={() => onFix({ brand: b.result, name: n.result })} className="justify-self-start !whitespace-normal text-left @lg:col-span-3">
      เปลี่ยน {typedAccentsLabel(pairs)}
    </Button>
  );
}

/* ---------------- 1. Slider Control (with live threshold description & clickable stops) ---------------- */
function SliderControl({ slider, value, onChange }: { slider: ClarifySliderConfig; value: number; onChange: (v: number) => void }) {
  const zone = activeZoneFor(slider, value);
  const span = Math.max(1, slider.max - slider.min);
  const pct = Math.max(0, Math.min(100, ((value - slider.min) / span) * 100));

  return (
    <div className="mt-3">
      <div className="flex items-end justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {cleanCopy(zone.label)}
          {zone.recommended && <Recommended />}
        </span>
        <span className="tnum text-2xl font-semibold">
          {value}
          {slider.unit}
        </span>
      </div>

      {/* Custom track with threshold markers + native accessible range */}
      <div className="relative flex h-11 items-center">
        <div className="relative h-2 w-full rounded-full bg-n-200">
          <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
          {/* Subtle threshold cut ticks along track */}
          {slider.zones.slice(1).map((z, i) => (
            <span key={i} aria-hidden className="pointer-events-none absolute top-1/2 h-2 w-0.5 -translate-y-1/2 bg-white" style={{ left: `${Math.max(0, Math.min(100, ((z.min - slider.min) / span) * 100))}%` }} />
          ))}
        </div>
        <input
          type="range"
          min={slider.min}
          max={slider.max}
          step={slider.step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={cleanCopy(zone.label)}
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full bg-transparent [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-knob [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1.5px_var(--ink),0_2px_6px_rgb(30_42_60/0.25)]"
        />
      </div>

      {/* Clickable breakpoint stops */}
      <div className="mt-1 flex flex-wrap gap-1.5">
        {slider.zones.map((z, idx) => {
          const anchor = zoneAnchor(slider, z, idx);
          return (
            <button key={`${z.min}-${z.max}`} type="button" onClick={() => onChange(anchor)} aria-pressed={z === zone} className={chipClass(z === zone, "tnum")}>
              {anchor}
              {slider.unit} {cleanCopy(z.label)}
            </button>
          );
        })}
      </div>

      {/* Live threshold explanation */}
      <p className="mt-3 rounded-2xl bg-n-100 px-4 py-3 text-sm text-ink-2">
        <span className="font-medium text-ink">
          ช่วง {zone.min === zone.max ? `${zone.min}${slider.unit}` : `${zone.min}–${zone.max}${slider.unit}`} ({cleanCopy(zone.label)}):{" "}
        </span>
        {cleanCopy(zone.desc)}
      </p>
    </div>
  );
}

/* ---------------- 2. Multi-Select Tag Chips ---------------- */
function MultiControl({ options, selected, onToggle }: { options: NonNullable<ClarifyQuestion["options"]>; selected: string[]; onToggle: (id: string) => void }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = selected.includes(opt.id);
        return (
          <button key={opt.id} type="button" title={cleanCopy(opt.desc)} onClick={() => onToggle(opt.id)} aria-pressed={active} className={chipClass(active, "!whitespace-normal py-2 text-left")}>
            {active && <Check size={15} strokeWidth={3} aria-hidden className="shrink-0" />}
            {cleanCopy(opt.label)}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- 3. Single-Select Picture Tiles ---------------- */
function TileControl({
  label,
  options,
  pictureOf,
  selected,
  page,
  onSelect,
}: {
  label: string;
  options: ClarifyOption[];
  pictureOf: (o: ClarifyOption) => string | undefined;
  selected: string[];
  page?: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className={cn("mt-3 grid gap-2.5", page ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")} role="radiogroup" aria-label={label}>
      {options.map((opt) => {
        const active = selected.includes(opt.id);
        const pic = pictureOf(opt);
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(opt.id)}
            title={cleanCopy(opt.desc)}
            className={cn("relative flex flex-col overflow-hidden rounded-2xl border-[1.5px] bg-white text-left transition-[border-color,box-shadow]", active ? "border-ink" : "border-line shadow-note hover:border-n-300")}
          >
            <span className="relative grid aspect-square w-full place-items-center bg-n-100">
              {pic ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pic} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
              ) : (
                <Ban size={26} className="text-n-400" aria-hidden />
              )}
            </span>
            {active && <Tick className="absolute right-2 top-2" />}
            <span className="block px-3 py-2.5">
              <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium leading-snug">
                {cleanCopy(opt.label)}
                {opt.recommended && <Recommended />}
              </span>
              {opt.desc && <span className="mt-0.5 line-clamp-2 block text-xs text-ink-2">{cleanCopy(opt.desc)}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- 4. Single-Select Cards (two-way questions too) ---------------- */
function ChoiceControl({ label, options, selected, page, onSelect }: { label: string; options: NonNullable<ClarifyQuestion["options"]>; selected: string[]; page?: boolean; onSelect: (id: string) => void }) {
  return (
    <div className={cn("mt-3 grid grid-cols-[minmax(0,1fr)] gap-2.5", page && "sm:grid-cols-2")} role="group" aria-label={label}>
      {options.map((opt) => {
        const active = selected.includes(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            aria-pressed={active}
            className={cn("relative min-h-13 rounded-2xl border-[1.5px] bg-white p-4 pr-12 text-left transition-[border-color,box-shadow]", active ? "border-ink" : "border-line shadow-note hover:border-n-300")}
          >
            <span className="flex flex-wrap items-center gap-2 font-medium">
              {cleanCopy(opt.label)}
              {opt.recommended && <Recommended />}
            </span>
            {opt.desc && <span className="mt-0.5 block text-sm text-ink-2">{cleanCopy(opt.desc)}</span>}
            {active && <Tick className="absolute right-4 top-4" />}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Inline Custom Answer ("พิมพ์คำตอบเองได้") ---------------- */
function CustomAnswerBox({ mode, active, value, onActivate, onChange }: { mode: "single" | "multi"; active: boolean; value: string; onActivate: () => void; onChange: (v: string) => void }) {
  if (!active)
    return (
      <Button variant="quiet" size="sm" onClick={onActivate} className="-ml-3 mt-2 !px-3">
        <Duo name="pen" size={18} />
        {mode === "multi" ? "พิมพ์เพิ่มเติมเอง" : "อื่น ๆ / พิมพ์คำตอบเอง"}
      </Button>
    );
  return (
    <label className="mt-3 block">
      <span className="text-sm font-medium">{mode === "multi" ? "ระบุเพิ่มเติมสำหรับข้อนี้" : "กำหนดคำตอบเอง"}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={mode === "multi" ? "พิมพ์สิ่งที่อยากเน้นเพิ่มในข้อนี้ได้เลย..." : "พิมพ์ความต้องการของคุณสำหรับข้อนี้ เช่น วางมุมขวาบนตอนพูดถึงผิวดี"}
        className={cn(inputClass, "mt-1.5")}
      />
    </label>
  );
}

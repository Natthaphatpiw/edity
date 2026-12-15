"use client";

/**
 * Dynamic, zero-typing preference controls generated per video:
 *   - slider : continuous range bar with live threshold explanations & clickable stops
 *   - choice : single-select card grid
 *   - toggle : crisp 2-way binary switch
 *   - multi  : compact multi-select tag chips
 *   - choice with pictures (option.preview / previews): a tile grid, e.g. "which look" with samples
 * Questions and options may depend on another answer (showWhen); hidden ones are not sent.
 */
import { useMemo, useState } from "react";
import { Ban, Check, PencilLine } from "lucide-react";
import type { ClarifyRequest, ConfirmProduct } from "@/lib/ai/pipeline-client";
import { typedAccents, typedAccentsLabel } from "@/lib/editor/accents";
import type { ClarifyAnswers, ClarifyCondition, ClarifyOption, ClarifyQuestion, ClarifySliderConfig, ClarifySliderZone } from "@/lib/ai/contracts";

interface Props {
  request: ClarifyRequest;
  theme: "light" | "dark";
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

export function ClarifyCards({ request, theme, onSubmit, onSkip }: Props) {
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

  const light = theme === "light";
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

  return (
    <div className={light ? "mx-auto w-full max-w-2xl px-4 py-7 md:py-10" : "space-y-2.5 rounded-2xl border border-ed-line bg-ed-panel-2 p-3 text-xs"}>
      {/* Header */}
      <div className={light ? "text-left" : "space-y-1"}>
        {light ? (
          <h2 className="text-2xl font-bold leading-snug">{onlyProducts ? "ตรวจชื่อสินค้าก่อนตัด" : `ขอถามก่อนตัด ${shown.length} ข้อ`}</h2>
        ) : (
          <p className="text-xs font-semibold text-ed-accent">{onlyProducts ? "ตรวจชื่อสินค้าก่อนตัด" : `ปรับแต่งสไตล์ ${shown.length} ข้อ`}</p>
        )}
        <p className={light ? "mt-1 text-sm text-ink-2" : "text-xs leading-snug text-ed-text/90"}>
          {onlyProducts ? "ชื่อเหล่านี้จะขึ้นบนคลิป แก้ให้ถูกก่อนได้เลย ถ้าถูกแล้วกดเริ่มตัดต่อ" : introText}
        </p>
      </div>

      {summaryText && (
        <p
          className={
            light
              ? "mt-4 rounded-xl border border-line bg-white px-4 py-3 text-left text-xs leading-relaxed text-ink-2"
              : "rounded-xl bg-black/30 px-2.5 py-2 text-xs leading-snug text-ed-muted"
          }
        >
          {summaryText}
        </p>
      )}

      {/* Dynamic Question Controls */}
      <div className={light ? "mt-5 space-y-4" : "space-y-3"}>
        {shown.map((q, qi) => (
          <div
            key={q.id}
            className={
              light
                ? "rounded-2xl border border-line bg-white p-4 text-left"
                : "rounded-xl border border-ed-line bg-black/25 p-2.5"
            }
          >
            <div className="flex items-baseline gap-2.5">
              <span className={light ? "text-xs font-bold tabular-nums text-ink-2" : "text-xs font-bold tabular-nums text-ed-muted"}>
                0{qi + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={light ? "text-base font-semibold leading-snug text-ink" : "font-semibold leading-snug text-white"}>{cleanCopy(q.question)}</p>
                  {q.inputType === "multi" && (
                    <span className={light ? "rounded-md bg-n-50 px-1.5 py-0.5 text-xs font-medium text-ink-2" : "rounded bg-white/10 px-1.5 py-0.5 text-xs text-ed-muted"}>
                      เลือกได้หลายข้อ
                    </span>
                  )}
                </div>
                {q.hint && <p className={light ? "mt-0.5 text-xs text-ink-2" : "mt-0.5 text-xs text-ed-muted"}>{cleanCopy(q.hint)}</p>}
              </div>
            </div>

            {q.inputType === "slider" && q.slider ? (
              <SliderControl
                slider={q.slider}
                value={typeof answers[q.id] === "number" ? (answers[q.id] as number) : q.slider.defaultValue}
                light={light}
                onChange={(v) => setSlider(q.id, v)}
              />
            ) : q.inputType === "multi" ? (
              <>
                <MultiControl
                  options={q.options ?? []}
                  selected={Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : []}
                  light={light}
                  onToggle={(id) => toggleMulti(q.id, id)}
                />
                <CustomAnswerBox
                  mode="multi"
                  active={!!customOpen[q.id] || !!(customTexts[q.id] ?? "").trim()}
                  value={customTexts[q.id] ?? ""}
                  light={light}
                  onActivate={() => setCustomOpen((cur) => ({ ...cur, [q.id]: !cur[q.id] }))}
                  onChange={(v) => setCustomTexts((cur) => ({ ...cur, [q.id]: v }))}
                />
              </>
            ) : (
              <>
                {(q.inputType === "choice" || !q.inputType) && visibleOptions(q, effective).some((o) => o.preview || o.previews) ? (
                  <TileControl
                    options={visibleOptions(q, effective)}
                    pictureOf={(o) => previewOf(q, o, effective)}
                    selected={Array.isArray(effective[q.id]) ? (effective[q.id] as string[]) : []}
                    light={light}
                    onSelect={(id) => selectSingle(q.id, id)}
                  />
                ) : q.inputType === "toggle" ? (
                  <ToggleControl
                    options={visibleOptions(q, effective)}
                    selected={Array.isArray(effective[q.id]) ? (effective[q.id] as string[]) : []}
                    light={light}
                    onSelect={(id) => selectSingle(q.id, id)}
                  />
                ) : (
                  <ChoiceControl
                    options={visibleOptions(q, effective)}
                    selected={Array.isArray(effective[q.id]) ? (effective[q.id] as string[]) : []}
                    light={light}
                    onSelect={(id) => selectSingle(q.id, id)}
                  />
                )}
                <CustomAnswerBox
                  mode="single"
                  active={first(effective[q.id]) === CUSTOM_ID || !!customOpen[q.id]}
                  value={customTexts[q.id] ?? ""}
                  light={light}
                  onActivate={() => activateCustomSingle(q.id)}
                  onChange={(v) => {
                    setCustomTexts((cur) => ({ ...cur, [q.id]: v }));
                    if (v.trim() && first(effective[q.id]) !== CUSTOM_ID) activateCustomSingle(q.id);
                  }}
                />
              </>
            )}
          </div>
        ))}
      </div>

      {products.length > 0 && (
        <ProductConfirm products={products} light={light} onChange={setProduct} />
      )}

      {/* Optional note toggle */}
      <div className={light ? "mt-4 text-left" : ""}>
        {!showNote ? (
          <button
            type="button"
            onClick={() => setShowNote(true)}
            className={light ? "text-xs font-medium text-ink-2 underline-offset-2 hover:text-ink hover:underline" : "text-xs text-ed-muted hover:text-white"}
          >
            + เพิ่มหมายเหตุเพิ่มเติม (ไม่บังคับ)
          </button>
        ) : (
          <input
            type="text"
            value={extraNote}
            onChange={(e) => setExtraNote(e.target.value)}
            placeholder="เช่น เน้นคำว่าราคาหลักร้อยให้ชัด หรือไม่ต้องใส่เพลงเลย"
            className={
              light
                ? "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-ink"
                : "w-full rounded-lg border border-ed-line bg-black/30 px-2.5 py-1.5 text-xs text-white outline-none focus:border-ed-accent"
            }
          />
        )}
      </div>

      {/* Actions */}
      <div className={light ? "mt-6 flex flex-col gap-2 sm:flex-row" : "flex flex-col gap-1.5 pt-1"}>
        <button
          type="button"
          onClick={submit}
          className={
            light
              ? "flex flex-1 items-center justify-center rounded-xl bg-ink py-3.5 text-sm font-bold text-white transition hover:bg-black active:scale-[0.99]"
              : "flex w-full items-center justify-center rounded-xl bg-ed-accent py-2 text-xs font-bold text-black transition hover:brightness-110"
          }
        >
          ยืนยันและเริ่มตัดต่อ
        </button>
        <button
          type="button"
          onClick={onSkip}
          className={
            light
              ? "flex items-center justify-center rounded-xl border border-line bg-white px-5 py-3.5 text-sm font-medium text-ink-2 transition hover:border-ink hover:text-ink"
              : "flex w-full items-center justify-center rounded-xl border border-ed-line py-1.5 text-xs text-ed-muted hover:bg-white/5 hover:text-white"
          }
        >
          ข้าม ใช้ค่าแนะนำ
        </button>
      </div>
    </div>
  );
}

/* ---------------- 0. The products the reader named: brand and name go on screen, so they are checked first ---------------- */
function ProductConfirm({ products, light, onChange }: { products: ConfirmProduct[]; light: boolean; onChange: (key: string, p: Partial<ConfirmProduct>) => void }) {
  const field = light
    ? "w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-ink pointer-coarse:min-h-11"
    : "w-full min-w-0 rounded-lg border border-ed-line bg-black/30 px-2.5 py-1.5 text-xs text-white outline-none focus:border-ed-accent";
  const at = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  return (
    <section className={light ? "mt-5 rounded-2xl border border-line bg-white p-4 text-left" : "rounded-xl border border-ed-line bg-black/25 p-2.5"}>
      <h3 className={light ? "text-sm font-semibold text-ink" : "text-xs font-semibold text-white"}>ชื่อสินค้าที่ AI อ่านได้</h3>
      <p className={light ? "mt-0.5 text-xs text-ink-2" : "text-xs text-ed-muted"}>
        แก้ชื่อแบรนด์ ชื่อรุ่น หรือเบอร์สีให้ตรงกับของจริง ชื่อที่นี่คือชื่อที่จะขึ้นบนคลิป
      </p>
      <ul className={light ? "mt-3 space-y-2.5" : "mt-2 space-y-2"}>
        {products.map((p) => (
          <li key={p.key} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] sm:items-center">
            <label className="sr-only" htmlFor={`brand-${p.key}`}>
              แบรนด์
            </label>
            <input id={`brand-${p.key}`} value={p.brand} placeholder="แบรนด์" onChange={(e) => onChange(p.key, { brand: e.target.value.normalize("NFC") })} className={field} />
            <label className="sr-only" htmlFor={`name-${p.key}`}>
              ชื่อรุ่นและเบอร์สี
            </label>
            <input
              id={`name-${p.key}`}
              value={p.name}
              placeholder="ชื่อรุ่น เบอร์สี"
              onChange={(e) => onChange(p.key, { name: e.target.value.normalize("NFC") })}
              className={field}
            />
            <span className={light ? "text-xs tabular-nums text-muted" : "text-xs tabular-nums text-ed-muted"}>นาที {at(p.at)}</span>
            <AccentFix brand={p.brand} name={p.name} light={light} onFix={(fix) => onChange(p.key, fix)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** a name typed as "Cle' de Peau" on a Thai keyboard: one tap puts the mark on the letter */
function AccentFix({ brand, name, light, onFix }: { brand: string; name: string; light: boolean; onFix: (p: { brand: string; name: string }) => void }) {
  const b = typedAccents(brand);
  const n = typedAccents(name);
  const pairs = [...b.pairs, ...n.pairs];
  if (!pairs.length) return null;
  return (
    <button
      type="button"
      onClick={() => onFix({ brand: b.result, name: n.result })}
      className={
        light
          ? "justify-self-start rounded-lg border border-line px-3 py-1.5 text-left text-xs text-ink hover:border-ink pointer-coarse:min-h-11 sm:col-span-3"
          : "justify-self-start rounded-md border border-ed-accent px-2 py-1 text-left text-xs text-white pointer-coarse:min-h-11 sm:col-span-3"
      }
    >
      เปลี่ยน {typedAccentsLabel(pairs)}
    </button>
  );
}

/* ---------------- 1. Slider Control (with live threshold description & clickable stops) ---------------- */
function SliderControl({
  slider,
  value,
  light,
  onChange,
}: {
  slider: ClarifySliderConfig;
  value: number;
  light: boolean;
  onChange: (v: number) => void;
}) {
  const zone = activeZoneFor(slider, value);
  const span = Math.max(1, slider.max - slider.min);
  const pct = Math.max(0, Math.min(100, ((value - slider.min) / span) * 100));

  return (
    <div className={light ? "mt-4 space-y-3" : "mt-3 space-y-2.5"}>
      {/* Current readout + active zone title */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={light ? "text-sm font-semibold text-ink" : "text-xs font-semibold text-white"}>{cleanCopy(zone.label)}</span>
          {zone.recommended && (
            <span
              className={
                light
                  ? "rounded-md bg-lime/70 px-1.5 py-0.5 text-xs font-semibold text-ink"
                  : "rounded bg-ed-accent/20 px-1.5 py-0.5 text-xs font-semibold text-ed-accent"
              }
            >
              แนะนำ
            </span>
          )}
        </div>
        <span
          className={
            light
              ? "rounded-lg bg-ink px-2.5 py-1 text-sm font-bold tabular-nums text-lime"
              : "rounded-md bg-ed-accent/20 px-2 py-0.5 text-xs font-bold tabular-nums text-ed-accent"
          }
        >
          {value}
          {slider.unit}
        </span>
      </div>

      {/* Custom track with threshold markers + native accessible range */}
      <div className="relative flex h-6 items-center">
        <div className={light ? "relative h-2 w-full rounded-full bg-black/10" : "relative h-1.5 w-full rounded-full bg-white/15"}>
          <div
            className={light ? "h-full rounded-full bg-ink" : "h-full rounded-full bg-ed-accent"}
            style={{ width: `${pct}%` }}
          />
          {/* Subtle threshold cut ticks along track */}
          {slider.zones.slice(1).map((z, i) => {
            const cutPct = Math.max(0, Math.min(100, ((z.min - slider.min) / span) * 100));
            return (
              <span
                key={i}
                aria-hidden
                className={light ? "pointer-events-none absolute top-1/2 h-3 w-px -translate-y-1/2 bg-black/25" : "pointer-events-none absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-white/30"}
                style={{ left: `${cutPct}%` }}
              />
            );
          })}
        </div>
        <input
          type="range"
          min={slider.min}
          max={slider.max}
          step={slider.step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={cleanCopy(zone.label)}
          className={
            light
              ? "absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
              : "absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ed-accent [&::-moz-range-thumb]:bg-ed-panel [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ed-accent [&::-webkit-slider-thumb]:bg-ed-panel"
          }
        />
      </div>

      {/* Clickable breakpoint stops */}
      <div className="flex flex-wrap gap-1.5">
        {slider.zones.map((z, idx) => {
          const anchor = zoneAnchor(slider, z, idx);
          const isCurrent = z === zone;
          return (
            <button
              key={`${z.min}-${z.max}`}
              type="button"
              onClick={() => onChange(anchor)}
              className={
                light
                  ? `rounded-lg border px-2 py-1 text-xs font-medium tabular-nums transition ${
                      isCurrent ? "border-ink bg-ink text-white" : "border-line bg-n-50 text-ink-2 hover:border-ink/40 hover:text-ink"
                    }`
                  : `rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums transition ${
                      isCurrent ? "border-ed-accent bg-ed-accent/20 text-ed-accent" : "border-ed-line bg-ed-panel text-ed-muted hover:text-white"
                    }`
              }
            >
              {anchor}
              {slider.unit} {cleanCopy(z.label)}
            </button>
          );
        })}
      </div>

      {/* Live threshold explanation box */}
      <div
        className={
          light
            ? "rounded-xl border border-line bg-n-50 px-3.5 py-2.5 text-xs leading-relaxed text-ink-2"
            : "rounded-lg border border-ed-line bg-ed-panel px-2.5 py-2 text-xs leading-snug text-ed-text/80"
        }
      >
        <span className={light ? "font-semibold text-ink" : "font-semibold text-white"}>
          ช่วง {zone.min === zone.max ? `${zone.min}${slider.unit}` : `${zone.min}–${zone.max}${slider.unit}`} ({cleanCopy(zone.label)}):{" "}
        </span>
        {cleanCopy(zone.desc)}
      </div>
    </div>
  );
}

/* ---------------- 2. Binary Toggle Switch Control (2-way) ---------------- */
function ToggleControl({
  options,
  selected,
  light,
  onSelect,
}: {
  options: NonNullable<ClarifyQuestion["options"]>;
  selected: string[];
  light: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className={light ? "mt-3 grid grid-cols-2 gap-2 rounded-xl bg-n-50 p-1" : "mt-2 grid grid-cols-2 gap-1.5 rounded-lg bg-black/30 p-1"}>
      {options.map((opt) => {
        const active = selected.includes(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            aria-pressed={active}
            className={
              light
                ? `rounded-lg px-3 py-2.5 text-left transition ${
                    active ? "bg-ink text-white shadow-sm" : "bg-transparent text-ink hover:bg-white/80"
                  }`
                : `rounded-md px-2.5 py-2 text-left transition ${
                    active ? "bg-ed-accent/20 text-white ring-1 ring-ed-accent" : "text-ed-text/80 hover:bg-white/5"
                  }`
            }
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={light ? "text-sm font-semibold leading-snug" : "text-xs font-semibold leading-snug"}>{cleanCopy(opt.label)}</span>
              {opt.recommended && (
                <span
                  className={
                    light
                      ? `rounded px-1.5 py-0.5 text-xs font-semibold ${active ? "bg-lime text-ink" : "bg-black/5 text-ink-2"}`
                      : "rounded bg-ed-accent/20 px-1 py-0.5 text-xs font-semibold text-ed-accent"
                  }
                >
                  แนะนำ
                </span>
              )}
            </div>
            {opt.desc && (
              <p className={light ? `mt-0.5 text-xs leading-snug ${active ? "text-white/75" : "text-ink-2"}` : "mt-0.5 text-xs leading-snug text-ed-muted"}>
                {cleanCopy(opt.desc)}
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- 3. Multi-Select Tag Chips ---------------- */
function MultiControl({
  options,
  selected,
  light,
  onToggle,
}: {
  options: NonNullable<ClarifyQuestion["options"]>;
  selected: string[];
  light: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div className={light ? "mt-3 flex flex-wrap gap-2" : "mt-2 flex flex-wrap gap-1.5"}>
      {options.map((opt) => {
        const active = selected.includes(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            title={cleanCopy(opt.desc)}
            onClick={() => onToggle(opt.id)}
            aria-pressed={active}
            className={
              light
                ? `inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                    active ? "border-ink bg-ink text-white" : "border-line bg-n-50 text-ink hover:border-ink/40 hover:bg-white"
                  }`
                : `inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    active ? "border-ed-accent bg-ed-accent/20 text-white" : "border-ed-line bg-ed-panel text-ed-text/80 hover:border-white/30"
                  }`
            }
          >
            <span
              className={
                light
                  ? `grid h-4 w-4 shrink-0 place-items-center rounded border ${active ? "border-lime bg-lime text-ink" : "border-ink/25 bg-white"}`
                  : `grid h-3.5 w-3.5 shrink-0 place-items-center rounded border ${active ? "border-ed-accent bg-ed-accent text-black" : "border-ed-line"}`
              }
            >
              {active && <Check size={10} strokeWidth={3} />}
            </span>
            <span>{cleanCopy(opt.label)}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- 5. Single-Select Picture Tiles ---------------- */
function TileControl({
  options,
  pictureOf,
  selected,
  light,
  onSelect,
}: {
  options: ClarifyOption[];
  pictureOf: (o: ClarifyOption) => string | undefined;
  selected: string[];
  light: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className={light ? "mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4" : "mt-2 grid grid-cols-3 gap-1.5"} role="radiogroup">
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
            className={
              light
                ? `group relative flex flex-col overflow-hidden rounded-xl border text-left transition ${
                    active ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/40"
                  }`
                : `relative flex flex-col overflow-hidden rounded-lg border text-left transition ${
                    active ? "border-ed-accent ring-1 ring-ed-accent" : "border-ed-line hover:border-white/30"
                  }`
            }
          >
            <span className={`relative grid aspect-square place-items-center ${light ? "bg-n-100" : "bg-white/[0.06]"}`}>
              {pic ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pic} alt="" loading="lazy" className="h-full w-full object-contain" />
              ) : (
                <Ban size={light ? 26 : 20} className={light ? "text-ink-2/50" : "text-ed-muted"} />
              )}
              {active && (
                <span className={`absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full ${light ? "bg-lime text-ink" : "bg-ed-accent text-black"}`}>
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
              {opt.recommended && (
                <span
                  className={
                    light
                      ? "absolute left-1.5 top-1.5 rounded-md bg-white/90 px-1.5 py-0.5 text-xs font-semibold text-ink shadow-sm"
                      : "absolute left-1 top-1 rounded bg-black/60 px-1 py-0.5 text-xs font-semibold text-ed-accent"
                  }
                >
                  แนะนำ
                </span>
              )}
            </span>
            <span className={light ? `px-2.5 py-2 ${active ? "bg-ink text-white" : "bg-white text-ink"}` : "px-1.5 py-1"}>
              <span className={light ? "block text-sm font-semibold leading-snug" : "block text-xs font-semibold leading-snug text-white"}>{cleanCopy(opt.label)}</span>
              {light && opt.desc && (
                <span className={`mt-0.5 line-clamp-2 block text-xs leading-snug ${active ? "text-white/75" : "text-ink-2"}`}>{cleanCopy(opt.desc)}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- 4. Single-Select Card Grid ---------------- */
function ChoiceControl({
  options,
  selected,
  light,
  onSelect,
}: {
  options: NonNullable<ClarifyQuestion["options"]>;
  selected: string[];
  light: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className={light ? "mt-3 grid gap-2 sm:grid-cols-2" : "mt-2 space-y-1.5"}>
      {options.map((opt) => {
        const active = selected.includes(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            aria-pressed={active}
            className={
              light
                ? `group relative flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                    active ? "border-ink bg-ink text-white" : "border-line bg-n-50 text-ink hover:border-ink/40 hover:bg-white"
                  }`
                : `flex w-full items-start justify-between gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                    active ? "border-ed-accent bg-ed-accent/15 text-white" : "border-ed-line bg-ed-panel text-ed-text/85 hover:border-white/30"
                  }`
            }
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={light ? "text-sm font-semibold leading-snug" : "text-xs font-semibold leading-snug"}>{cleanCopy(opt.label)}</span>
                {opt.recommended && (
                  <span
                    className={
                      light
                        ? `rounded-md px-1.5 py-0.5 text-xs font-semibold ${active ? "bg-lime text-ink" : "bg-black/5 text-ink-2"}`
                        : "rounded bg-ed-accent/20 px-1.5 py-0.5 text-xs font-semibold text-ed-accent"
                    }
                  >
                    แนะนำ
                  </span>
                )}
              </div>
              {opt.desc && (
                <p className={light ? `mt-1 text-xs leading-relaxed ${active ? "text-white/75" : "text-ink-2"}` : "mt-0.5 text-xs leading-snug text-ed-muted"}>
                  {cleanCopy(opt.desc)}
                </p>
              )}
            </div>
            <span
              className={
                light
                  ? `mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                      active ? "border-lime bg-lime text-ink" : "border-ink/25 bg-white"
                    }`
                  : `mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                      active ? "border-ed-accent bg-ed-accent text-black" : "border-ed-line"
                    }`
              }
            >
              {active && <Check size={10} strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Inline Custom Answer ("พิมพ์คำตอบเองได้") ---------------- */
function CustomAnswerBox({
  mode,
  active,
  value,
  light,
  onActivate,
  onChange,
}: {
  mode: "single" | "multi";
  active: boolean;
  value: string;
  light: boolean;
  onActivate: () => void;
  onChange: (v: string) => void;
}) {
  return (
    <div className={light ? "mt-2.5" : "mt-2"}>
      {!active ? (
        <button
          type="button"
          onClick={onActivate}
          className={
            light
              ? "inline-flex items-center gap-1.5 rounded-xl border border-dashed border-n-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-2 transition hover:border-ink hover:text-ink"
              : "inline-flex items-center gap-1.5 rounded-lg border border-dashed border-ed-line px-2.5 py-1 text-xs text-ed-muted transition hover:border-white/40 hover:text-white"
          }
        >
          <PencilLine size={12} aria-hidden />
          {mode === "multi" ? "พิมพ์เพิ่มเติมเอง" : "อื่น ๆ / พิมพ์คำตอบเอง"}
        </button>
      ) : (
        <div
          className={
            light
              ? "rounded-xl border border-ink bg-white p-2.5"
              : "rounded-lg border border-ed-accent bg-black/30 p-2"
          }
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className={light ? "inline-flex items-center gap-1.5 text-xs font-semibold text-ink" : "inline-flex items-center gap-1.5 text-xs font-semibold text-ed-accent"}>
              <PencilLine size={12} aria-hidden />
              {mode === "multi" ? "ระบุเพิ่มเติมสำหรับข้อนี้" : "กำหนดคำตอบเอง"}
            </span>
          </div>
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              mode === "multi"
                ? "พิมพ์สิ่งที่อยากเน้นเพิ่มในข้อนี้ได้เลย..."
                : "พิมพ์ความต้องการของคุณสำหรับข้อนี้ เช่น วางมุมขวาบนตอนพูดถึงผิวดี"
            }
            className={
              light
                ? "w-full rounded-lg border border-line bg-n-50 px-3 py-2 text-xs text-ink outline-none placeholder:text-muted focus:border-sky-deep focus:bg-white"
                : "w-full rounded-md border border-ed-line bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none focus:border-ed-accent"
            }
          />
        </div>
      )}
    </div>
  );
}

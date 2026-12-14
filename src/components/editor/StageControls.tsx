"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pipette, Plus } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { HUE_RANGES, type ChromaKey, type Clip, type ClipMask, type CurvePoint, type FilterSettings, type HueRange, type HueShift, type ImageClip, type VideoClip } from "@/lib/editor/types";
import { STRAIGHT, curveFn, isStraight, tidyCurve } from "@/lib/editor/curve";
import { stageSupported, watchStage } from "@/lib/editor/stage";
import { Chip, ColorField, Row, Section, Slider, Toggle, btn, cx, textAction } from "./ui";

type Gesture = { onStart: () => void; onEnd: () => void };

/** whether this browser can draw the per-pixel tools right now */
export function useStageSupport() {
  return useSyncExternalStore(watchStage, stageSupported, () => true);
}

const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`;
const zeroish = (v: number) => (Math.abs(v) < 0.01 ? undefined : v);

/* ------------------------------ sliders that join the existing colour sections ------------------------------ */

export function LightDetailRows({ filter, set, g }: { filter: FilterSettings; set: (p: Partial<FilterSettings>) => void; g: Gesture }) {
  return (
    <>
      <Row label="ส่วนสว่าง">
        <Slider value={filter.highlights ?? 0} min={-1} max={1} {...g} onChange={(v) => set({ highlights: zeroish(v) })} format={pct} />
      </Row>
      <Row label="ส่วนมืด">
        <Slider value={filter.shadows ?? 0} min={-1} max={1} {...g} onChange={(v) => set({ shadows: zeroish(v) })} format={pct} />
      </Row>
    </>
  );
}

export function SharpGrainRows({ filter, set, g }: { filter: FilterSettings; set: (p: Partial<FilterSettings>) => void; g: Gesture }) {
  return (
    <>
      <Row label="คมชัด">
        <Slider value={filter.sharpen ?? 0} min={0} max={1} {...g} onChange={(v) => set({ sharpen: zeroish(v) })} format={(v) => `${Math.round(v * 100)}`} />
      </Row>
      <Row label="เกรนฟิล์ม">
        <Slider value={filter.grain ?? 0} min={0} max={1} {...g} onChange={(v) => set({ grain: zeroish(v) })} format={(v) => `${Math.round(v * 100)}`} />
      </Row>
    </>
  );
}

/* ------------------------------ tone curve ------------------------------ */

const CURVE_SHAPES: { label: string; points: CurvePoint[] }[] = [
  { label: "คอนทราสต์", points: [{ x: 0, y: 0 }, { x: 0.25, y: 0.18 }, { x: 0.75, y: 0.82 }, { x: 1, y: 1 }] },
  { label: "สว่างขึ้น", points: [{ x: 0, y: 0 }, { x: 0.5, y: 0.62 }, { x: 1, y: 1 }] },
  { label: "มืดลง", points: [{ x: 0, y: 0 }, { x: 0.5, y: 0.38 }, { x: 1, y: 1 }] },
  { label: "ซีดแบบฟิล์ม", points: [{ x: 0, y: 0.08 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.94 }] },
];

/**
 * The curve box: input level left to right, output level bottom to top. Drag a point, click an empty
 * spot to add one, or use the keyboard on a point (arrows move it, Delete removes it).
 */
export function ToneCurve({ filter, onChange, g }: { filter: FilterSettings; onChange: (f: FilterSettings, live?: boolean) => void; g: Gesture }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const pts = tidyCurve(filter.curve);
  const f = curveFn(pts);
  const write = (next: CurvePoint[], live: boolean) => {
    const tidy = tidyCurve(next);
    onChange({ ...filter, curve: tidy.length === 2 && isStraight(tidy) ? undefined : tidy, preset: "custom" }, live);
  };
  const isEnd = (i: number) => i === 0 || i === pts.length - 1;

  const place = (i: number, x: number, y: number) => {
    const lo = isEnd(i) ? pts[i].x : pts[i - 1].x + 0.02;
    const hi = isEnd(i) ? pts[i].x : pts[i + 1].x - 0.02;
    return pts.map((p, j) => (j === i ? { x: Math.max(lo, Math.min(hi, x)), y: Math.max(0, Math.min(1, y)) } : p));
  };
  const at = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height, px: r.width };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const p = at(e);
    const reach = 22 / p.px;
    let i = pts.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < reach);
    g.onStart();
    if (i < 0) {
      // an empty spot: a new point there, already in hand
      const x = Math.max(0.02, Math.min(0.98, p.x));
      const next = tidyCurve([...pts, { x, y: Math.max(0, Math.min(1, p.y)) }]);
      i = next.findIndex((q) => Math.abs(q.x - x) < 0.004);
      if (i < 0) return g.onEnd();
      write(next, true);
    }
    drag.current = i;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const i = drag.current;
    if (i === null || i >= pts.length) return;
    const p = at(e);
    write(place(i, p.x, p.y), true);
  };
  const onPointerUp = () => {
    if (drag.current === null) return;
    drag.current = null;
    g.onEnd();
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const move = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] }[e.key];
    if (move) write(place(i, pts[i].x + move[0], pts[i].y + move[1]), false);
    else if ((e.key === "Delete" || e.key === "Backspace") && !isEnd(i)) write(pts.filter((_, j) => j !== i), false);
    else return;
    // handled here: the editor's own shortcuts for these keys stay out of it
    e.preventDefault();
    e.stopPropagation();
  };

  const addPoint = () => {
    // in the middle of the widest gap, on the line as it is now
    let best = 0;
    for (let i = 1; i < pts.length - 1; i++) if (pts[i + 1].x - pts[i].x > pts[best + 1].x - pts[best].x) best = i;
    const x = (pts[best].x + pts[best + 1].x) / 2;
    write([...pts, { x, y: f(x) }], false);
  };

  const path = Array.from({ length: 65 }, (_, i) => `${i === 0 ? "M" : "L"}${((i / 64) * 100).toFixed(2)} ${(100 - f(i / 64) * 100).toFixed(2)}`).join(" ");
  return (
    <Section
      title="เส้นโค้งโทน"
      right={
        filter.curve && (
          <button type="button" onClick={() => write(STRAIGHT, false)} className={cx(textAction, "text-ed-muted hover:text-ed-text")}>
            คืนเส้นตรง
          </button>
        )
      }
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="รูปเส้นโค้งสำเร็จรูป">
        {CURVE_SHAPES.map((sh) => (
          <Chip key={sh.label} onClick={() => write(sh.points, false)}>
            {sh.label}
          </Chip>
        ))}
      </div>
      <div
        ref={boxRef}
        className="relative mx-auto aspect-square w-full max-w-[240px] touch-none rounded-md bg-ed-panel-2 ring-1 ring-ed-line"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          {[25, 50, 75].map((v) => (
            <g key={v} stroke="var(--ed-line)" strokeWidth="1" vectorEffect="non-scaling-stroke">
              <line x1={v} y1="0" x2={v} y2="100" vectorEffect="non-scaling-stroke" />
              <line x1="0" y1={v} x2="100" y2={v} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          <line x1="0" y1="100" x2="100" y2="0" stroke="var(--ed-line)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <path d={path} fill="none" stroke="var(--ed-text)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {pts.map((p, i) => (
          <button
            key={i}
            type="button"
            aria-label={`จุดที่ ${i + 1} ของเส้นโค้ง: ความสว่างเดิม ${Math.round(p.x * 100)} กลายเป็น ${Math.round(p.y * 100)}`}
            title={isEnd(i) ? "ลากขึ้นลง หรือใช้ลูกศร" : "ลาก หรือใช้ลูกศร กด Delete เพื่อลบจุด"}
            onKeyDown={(e) => onKey(e, i)}
            className="absolute grid h-7 w-10 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center rounded-full active:cursor-grabbing pointer-coarse:h-11 mouse:w-7"
            style={{ left: `${p.x * 100}%`, top: `${(1 - p.y) * 100}%` }}
          >
            <span className="h-3 w-3 rounded-full border-2 border-ed-text bg-white" />
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs leading-relaxed text-ed-muted">ซ้ายคือส่วนมืด ขวาคือส่วนสว่าง ดึงเส้นขึ้นให้สว่าง ดึงลงให้มืด</p>
        <button type="button" onClick={addPoint} disabled={pts.length >= 8} className={cx(btn.line, "h-8 shrink-0 px-2.5 text-xs pointer-coarse:h-11")}>
          <Plus size={13} aria-hidden /> เพิ่มจุด
        </button>
      </div>
    </Section>
  );
}

/* ------------------------------ one colour family at a time ------------------------------ */

const FAMILY: Record<HueRange, { label: string; swatch: string }> = {
  red: { label: "แดง", swatch: "#e5484d" },
  yellow: { label: "เหลือง", swatch: "#f2c300" },
  green: { label: "เขียว", swatch: "#30a46c" },
  cyan: { label: "ฟ้าอมเขียว", swatch: "#12a5b5" },
  blue: { label: "น้ำเงิน", swatch: "#3e63dd" },
  magenta: { label: "ม่วงชมพู", swatch: "#d6409f" },
};
const NO_SHIFT: HueShift = { hue: 0, sat: 0, lum: 0 };
const shifted = (b: HueShift | undefined) => !!b && (Math.abs(b.hue) >= 0.01 || Math.abs(b.sat) >= 0.01 || Math.abs(b.lum) >= 0.01);

export function ColorFamilies({ filter, onChange, g }: { filter: FilterSettings; onChange: (f: FilterSettings, live?: boolean) => void; g: Gesture }) {
  const [range, setRange] = useState<HueRange>("red");
  const band = filter.hsl?.[range] ?? NO_SHIFT;
  const write = (p: Partial<HueShift>, live = true) => {
    const hsl = { ...(filter.hsl ?? {}), [range]: { ...band, ...p } };
    for (const k of HUE_RANGES) if (!shifted(hsl[k])) delete hsl[k];
    onChange({ ...filter, hsl: Object.keys(hsl).length ? hsl : undefined, preset: "custom" }, live);
  };
  return (
    <Section
      title="ปรับทีละสี"
      right={
        filter.hsl && (
          <button type="button" onClick={() => onChange({ ...filter, hsl: undefined, preset: "custom" })} className={cx(textAction, "text-ed-muted hover:text-ed-text")}>
            คืนค่าทุกสี
          </button>
        )
      }
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="เลือกกลุ่มสีที่จะปรับ">
        {HUE_RANGES.map((r) => (
          <Chip key={r} active={r === range} onClick={() => setRange(r)}>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full ring-1 ring-n-900/15" style={{ background: FAMILY[r].swatch }} />
              {FAMILY[r].label}
              {shifted(filter.hsl?.[r]) && <span className="sr-only"> (ปรับแล้ว)</span>}
              {shifted(filter.hsl?.[r]) && <span aria-hidden className="h-1 w-1 rounded-full bg-ed-text" />}
            </span>
          </Chip>
        ))}
      </div>
      <Row label="เฉด">
        <Slider value={band.hue} min={-1} max={1} {...g} onChange={(v) => write({ hue: v })} format={(v) => `${v > 0 ? "+" : ""}${Math.round(v * 30)}°`} />
      </Row>
      <Row label="ความสด">
        <Slider value={band.sat} min={-1} max={1} {...g} onChange={(v) => write({ sat: v })} format={pct} />
      </Row>
      <Row label="ความสว่าง">
        <Slider value={band.lum} min={-1} max={1} {...g} onChange={(v) => write({ lum: v })} format={pct} />
      </Row>
      <p className="text-xs leading-relaxed text-ed-muted">มีผลเฉพาะส่วนของภาพที่เป็นสี{FAMILY[range].label} ส่วนที่เป็นสีเทา ขาว หรือดำไม่เปลี่ยน</p>
    </Section>
  );
}

/* ------------------------------ green screen and mask ------------------------------ */

type Media = VideoClip | ImageClip;
type Patch = (p: Partial<Clip>) => void;

const DEFAULT_KEY: ChromaKey = { color: "#00b140", tolerance: 0.35, softness: 0.2, spill: 0.5 };

export function GreenScreen({ clip, patch, livePatch, g }: { clip: Media; patch: Patch; livePatch: Patch; g: Gesture }) {
  const picking = useEditor((s) => s.pickColor === clip.id);
  const key = clip.chroma;
  const set = (p: Partial<ChromaKey>, live = true) => (live ? livePatch : patch)({ chroma: { ...(key ?? DEFAULT_KEY), ...p } } as Partial<Clip>);
  const pick = (on: boolean) => useEditor.setState({ pickColor: on ? clip.id : null });
  // leaving this clip's colour tools also leaves colour picking
  useEffect(() => () => void (useEditor.getState().pickColor === clip.id && useEditor.setState({ pickColor: null })), [clip.id]);
  return (
    <Section title="กรีนสกรีน (ลบสีพื้นหลัง)">
      <Row label="เปิดใช้">
        <Toggle
          label="ลบสีพื้นหลังของคลิปนี้"
          checked={!!key}
          onChange={(v) => {
            if (!v) pick(false);
            patch({ chroma: v ? DEFAULT_KEY : undefined } as Partial<Clip>);
          }}
        />
      </Row>
      {key ? (
        <>
          <Row label="สีที่ลบ">
            <ColorField value={key.color} onChange={(v) => /^#[0-9a-f]{6}$/i.test(v) && set({ color: v }, false)} />
          </Row>
          <button type="button" aria-pressed={picking} onClick={() => pick(!picking)} className={cx(picking ? btn.sky : btn.line, "h-9 w-full pointer-coarse:h-11")}>
            <Pipette size={14} aria-hidden /> {picking ? "คลิกบนภาพตรงสีที่จะลบ (กดอีกครั้งเพื่อยกเลิก)" : "ดูดสีจากภาพ"}
          </button>
          <Row label="ช่วงสีที่ลบ">
            <Slider value={key.tolerance} min={0} max={1} {...g} onChange={(v) => set({ tolerance: v })} format={(v) => `${Math.round(v * 100)}`} />
          </Row>
          <Row label="ขอบนุ่ม">
            <Slider value={key.softness} min={0} max={1} {...g} onChange={(v) => set({ softness: v })} format={(v) => `${Math.round(v * 100)}`} />
          </Row>
          <Row label="ลดสีสะท้อน">
            <Slider value={key.spill} min={0} max={1} {...g} onChange={(v) => set({ spill: v })} format={(v) => `${Math.round(v * 100)}`} />
          </Row>
          <p className="text-xs leading-relaxed text-ed-muted">วางคลิปนี้ไว้แทร็กบน แล้ววางภาพพื้นหลังใหม่ไว้แทร็กล่าง ส่วนที่ถูกลบจะเห็นทะลุลงไป</p>
        </>
      ) : (
        <p className="text-xs leading-relaxed text-ed-muted">ใช้กับคลิปที่ถ่ายหน้าฉากสีเดียว เช่น ผ้าเขียวหรือผ้าน้ำเงิน สีนั้นจะหายไปและเห็นชั้นที่อยู่ข้างล่างแทน</p>
      )}
    </Section>
  );
}

const DEFAULT_MASK: ClipMask = { shape: "ellipse", x: 0.5, y: 0.5, w: 0.7, h: 0.7, feather: 0.1 };

export function MaskSection({ clip, patch, livePatch, g }: { clip: Media; patch: Patch; livePatch: Patch; g: Gesture }) {
  const m = clip.mask;
  const set = (p: Partial<ClipMask>, live = true) => (live ? livePatch : patch)({ mask: { ...(m ?? DEFAULT_MASK), ...p } } as Partial<Clip>);
  const pc = (v: number) => `${Math.round(v)}%`;
  return (
    <Section title="มาสก์ (โชว์เฉพาะบางส่วน)">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="รูปร่างของมาสก์">
        <Chip active={!m} onClick={() => patch({ mask: undefined } as Partial<Clip>)}>
          ไม่มี
        </Chip>
        <Chip active={m?.shape === "rect"} onClick={() => set({ shape: "rect" }, false)}>
          สี่เหลี่ยม
        </Chip>
        <Chip active={m?.shape === "ellipse"} onClick={() => set({ shape: "ellipse" }, false)}>
          วงรี
        </Chip>
      </div>
      {m ? (
        <>
          <Row label="ซ้าย–ขวา">
            <Slider value={m.x * 100} min={0} max={100} step={0.5} {...g} onChange={(v) => set({ x: v / 100 })} format={pc} />
          </Row>
          <Row label="บน–ล่าง">
            <Slider value={m.y * 100} min={0} max={100} step={0.5} {...g} onChange={(v) => set({ y: v / 100 })} format={pc} />
          </Row>
          <Row label="กว้าง">
            <Slider value={m.w * 100} min={2} max={150} step={0.5} {...g} onChange={(v) => set({ w: v / 100 })} format={pc} />
          </Row>
          <Row label="สูง">
            <Slider value={m.h * 100} min={2} max={150} step={0.5} {...g} onChange={(v) => set({ h: v / 100 })} format={pc} />
          </Row>
          <Row label="ขอบนุ่ม">
            <Slider value={m.feather} min={0} max={1} {...g} onChange={(v) => set({ feather: v })} format={(v) => `${Math.round(v * 100)}`} />
          </Row>
          <Row label="กลับด้าน">
            <Toggle label="โชว์ทุกส่วนยกเว้นในกรอบ" checked={!!m.invert} onChange={(v) => set({ invert: v || undefined }, false)} />
          </Row>
          <p className="text-xs leading-relaxed text-ed-muted">บนจอพรีวิว ลากกรอบเส้นประเพื่อย้ายมาสก์ และลากจุดที่มุมกรอบเพื่อปรับขนาด</p>
        </>
      ) : (
        <p className="text-xs leading-relaxed text-ed-muted">เลือกรูปร่าง แล้วภาพจะเหลือเฉพาะส่วนที่อยู่ในกรอบ ใช้ทำภาพวงกลม หรือเน้นสินค้าตรงกลางจอ</p>
      )}
    </Section>
  );
}

/** shown in place of the per-pixel tools when the browser cannot run them */
export function StageMissing({ inUse }: { inUse: boolean }) {
  return (
    <Section title="เครื่องมือภาพขั้นสูง">
      <p className="text-xs leading-relaxed text-ed-muted">
        เบราว์เซอร์นี้เปิดการประมวลผลภาพด้วยการ์ดจอไม่ได้ จึงใช้เส้นโค้งโทน ปรับทีละสี คมชัด เกรน กรีนสกรีน และมาสก์ไม่ได้ เครื่องมืออื่นใช้ได้ตามปกติ
        {inUse && " คลิปนี้ตั้งค่าเครื่องมือเหล่านั้นไว้ ตอนนี้ภาพจึงแสดงโดยไม่มีผลของมัน"}
      </p>
    </Section>
  );
}

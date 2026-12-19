"use client";

/**
 * The graph of a keyframed move: how the value travels between the two keys the playhead is between.
 * Ready-made curves, and one drawn by hand with two handles.
 */
import { useRef, useState } from "react";
import { useEditor } from "@/lib/editor/store";
import type { Clip, EaseCurve, KeyEase, KeyProp } from "@/lib/editor/types";
import { DEFAULT_CURVE, EASE_GROUPS, cleanCurve, easeInfo, easeValue } from "@/lib/editor/easing";
import { clipTime, curveAt, easeAt, setEaseAll, setEaseAt, stretchAt } from "@/lib/editor/keyframes";
import { Toggle, cx } from "./ui";
import { press } from "@/components/ui/Button";

const st = () => useEditor.getState();
const mapClip = (id: string, fn: (c: Clip) => Clip) => (p: ReturnType<typeof st>["project"]) => ({ ...p, clips: p.clips.map((c) => (c.id === id ? fn(c) : c)) });

/** the curve as an SVG path in a w x h box; the value may leave 0..1, so a quarter of the height is spare above and below */
function curvePath(ease: KeyEase, curve: EaseCurve | undefined, w: number, h: number) {
  const pad = h * 0.2;
  const n = 28;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const p = i / n;
    const v = easeValue(ease, curve, p);
    d += `${i ? "L" : "M"}${(p * w).toFixed(1)} ${(h - pad - v * (h - pad * 2)).toFixed(1)}`;
  }
  return d;
}

/** a small drawing of a curve, for a button or a tile */
export function CurveIcon({ ease, curve, w = 28, h = 20, className }: { ease: KeyEase; curve?: EaseCurve; w?: number; h?: number; className?: string }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className={cx("shrink-0", className)}>
      <path d={curvePath(ease, curve, w, h)} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** the picker that opens under a keyframed value */
export function GraphPicker({ clip, prop }: { clip: Clip; prop: KeyProp }) {
  const lt = useEditor((s) => clipTime(clip, s.currentTime));
  const [together, setTogether] = useState(true);
  const now = easeAt(clip, prop, lt);
  const curve = curveAt(clip, prop, lt);
  const stretch = stretchAt(clip, prop, lt);
  const put = (ease: KeyEase, cv?: EaseCurve, live = false) => {
    const fn = (c: Clip) => (together ? setEaseAll(c, clipTime(c, st().currentTime), ease, cv) : setEaseAt(c, prop, clipTime(c, st().currentTime), ease, cv));
    if (live) st().live(mapClip(clip.id, fn));
    else st().commit(mapClip(clip.id, fn));
  };
  /** shows the move: plays the stretch once */
  const show = () => stretch && st().playRange(clip.start + stretch.from - 0.15, clip.start + stretch.to + 0.3, st().currentTime);
  const choose = (ease: KeyEase, cv?: EaseCurve) => {
    put(ease, cv);
    show();
  };
  return (
    <div className="basis-full space-y-2.5 pt-1.5">
      {!stretch && <p className="leading-relaxed text-ed-muted">เลื่อนหัวอ่านไปอยู่ระหว่างคีย์เฟรมสองจุด กราฟจะเปลี่ยนจังหวะการเคลื่อนของช่วงนั้น</p>}
      {EASE_GROUPS.map((g) => (
        <div key={g.label}>
          <h4 className="mb-1 text-ed-muted">{g.label}</h4>
          <div className="grid grid-cols-3 gap-1.5">
            {g.items.map((it) => {
              const on = now === it.id;
              return (
                <button
                  key={it.id}
                  type="button"
                  aria-pressed={on}
                  title={it.name}
                  onClick={() => choose(it.id)}
                  className={cx("flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center leading-tight", press, on ? "bg-ed-text text-white" : "bg-white text-ed-text hover:bg-n-200")}
                >
                  <CurveIcon ease={it.id} w={36} h={24} />
                  <span>{it.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div>
        <h4 className="mb-1 text-ed-muted">วาดเอง</h4>
        {now === "custom" ? (
          <CurveEditor
            curve={curve ?? DEFAULT_CURVE}
            onStart={() => st().beginGesture()}
            onChange={(cv) => put("custom", cv, true)}
            onEnd={() => {
              st().endGesture();
              show();
            }}
          />
        ) : (
          <button type="button" onClick={() => choose("custom", DEFAULT_CURVE)} className={cx("flex min-h-11 w-full items-center gap-2 rounded-xl bg-white px-3 text-left text-ed-text hover:bg-n-200", press)}>
            <CurveIcon ease="custom" curve={DEFAULT_CURVE} />
            กำหนดเส้นโค้งเอง
          </button>
        )}
      </div>
      <label className="flex min-h-8 items-center justify-between gap-3 text-ed-text">
        <span>ใช้กับทุกค่าที่ขยับในช่วงนี้</span>
        <Toggle checked={together} onChange={setTogether} label="ใช้กราฟเดียวกันกับทุกค่าที่ขยับในช่วงนี้" />
      </label>
    </div>
  );
}

const BOX = 200;
const PAD_Y = 50; // room above 1 and below 0 for curves that overshoot
const toX = (x: number) => x * BOX;
const toY = (y: number) => PAD_Y + (1 - y) * BOX;

/** a cubic bezier from the lower left to the upper right, shaped by dragging its two handles (or with the arrow keys) */
function CurveEditor({ curve, onStart, onChange, onEnd }: { curve: EaseCurve; onStart: () => void; onChange: (c: EaseCurve) => void; onEnd: () => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<0 | 1 | null>(null);
  const keying = useRef(false);
  const move = (i: 0 | 1, x: number, y: number) => {
    const next = [...curve] as EaseCurve;
    next[i * 2] = x;
    next[i * 2 + 1] = y;
    const cv = cleanCurve(next);
    if (cv) onChange(cv);
  };
  const at = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * BOX;
    const sy = ((e.clientY - r.top) / r.height) * (BOX + PAD_Y * 2);
    return { x: sx / BOX, y: 1 - (sy - PAD_Y) / BOX };
  };
  const handle = (i: 0 | 1, name: string) => {
    const x = curve[i * 2],
      y = curve[i * 2 + 1];
    return (
      <g>
        <line x1={toX(i)} y1={toY(i)} x2={toX(x)} y2={toY(y)} stroke="currentColor" strokeWidth={1} className="text-n-400" />
        <circle
          cx={toX(x)}
          cy={toY(y)}
          r={9}
          tabIndex={0}
          role="slider"
          aria-label={name}
          aria-valuetext={`${x.toFixed(2)}, ${y.toFixed(2)}`}
          aria-valuenow={Math.round(x * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="cursor-grab fill-ed-text stroke-white outline-none focus-visible:stroke-ed-accent"
          strokeWidth={2.5}
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            e.preventDefault();
            (e.target as Element).setPointerCapture(e.pointerId);
            drag.current = i;
            onStart();
          }}
          onPointerMove={(e) => {
            if (drag.current !== i) return;
            const p = at(e);
            move(i, p.x, p.y);
          }}
          onPointerUp={() => {
            if (drag.current !== i) return;
            drag.current = null;
            onEnd();
          }}
          onPointerCancel={() => {
            if (drag.current !== i) return;
            drag.current = null;
            onEnd();
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 0.1 : 0.02;
            const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
            if (!d) return;
            e.preventDefault();
            if (!keying.current) {
              keying.current = true;
              onStart();
            }
            move(i, x + d[0], y + d[1]);
          }}
          onKeyUp={() => {
            if (!keying.current) return;
            keying.current = false;
            onEnd();
          }}
        />
      </g>
    );
  };
  return (
    <div className="rounded-xl bg-white p-2">
      <svg ref={svg} viewBox={`-12 0 ${BOX + 24} ${BOX + PAD_Y * 2}`} className="block w-full select-none text-ed-text" role="group" aria-label="เส้นโค้งกำหนดเอง">
        <rect x={0} y={PAD_Y} width={BOX} height={BOX} rx={6} className="fill-n-50 stroke-n-200" strokeWidth={1} />
        <line x1={0} y1={toY(0)} x2={BOX} y2={toY(1)} className="stroke-n-300" strokeWidth={1} strokeDasharray="4 4" />
        <path
          d={`M0 ${toY(0)} C ${toX(curve[0])} ${toY(curve[1])}, ${toX(curve[2])} ${toY(curve[3])}, ${BOX} ${toY(1)}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        {handle(0, "จุดจับช่วงต้น")}
        {handle(1, "จุดจับช่วงปลาย")}
      </svg>
      <p className="px-1 pt-1 leading-relaxed text-ed-muted">ลากจุดสองจุดเพื่อดัดเส้น แนวนอนคือเวลา แนวตั้งคือระยะที่ไปถึง เส้นชันตรงไหน ภาพขยับเร็วตรงนั้น</p>
    </div>
  );
}

/** the name of a graph, for a button */
export const easeLabel = (ease: KeyEase) => easeInfo(ease)?.label ?? "สม่ำเสมอ";

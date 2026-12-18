"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn, count, thDate } from "@/lib/util/format";

/**
 * One number over time, on the days it was really given: nothing is filled in between, so the line
 * joins the days there are. Pointing or the arrow keys read one day; the same numbers are in the
 * table under it.
 */
export type Point = { day: string; value: number };

const H = 220;
const PAD = { top: 14, right: 14, bottom: 28, left: 52 };
const at = (day: string) => Date.parse(`${day}T00:00:00+07:00`);

/** round numbers around the line. Not from zero: a channel of 12,000 that grew by 80 would look flat */
function scale(values: number[]) {
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const span = hi - lo || Math.max(2, Math.round(hi * 0.1));
  const raw = span / 3;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!);
  const from = Math.max(0, Math.floor((hi === lo ? lo - step : lo) / step) * step);
  const ticks = [from];
  while (ticks[ticks.length - 1] < hi || ticks.length < 3) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export function Trend({ points, label, unit }: { points: Point[]; label: string; unit: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ticks = scale(points.map((p) => p.value));
  const [t0, t1] = [at(points[0].day), at(points[points.length - 1].day)];
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const plot = Math.max(0, width - PAD.left - PAD.right);
  const x = (day: string) => PAD.left + (t1 > t0 ? ((at(day) - t0) / (t1 - t0)) * plot : plot / 2);
  const y = (v: number) => PAD.top + (1 - (v - low) / (high - low)) * (H - PAD.top - PAD.bottom);
  // a label for the last day, then for every one that has room before it
  const named: number[] = [];
  for (let i = points.length - 1, edge = Infinity; i >= 0; i--) {
    const px = x(points[i].day);
    if (px > edge - 68) continue;
    named.push(i);
    edge = px;
  }

  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const px = clientX - r.left;
    setActive(points.reduce((best, p, i) => (Math.abs(x(p.day) - px) < Math.abs(x(points[best].day) - px) ? i : best), 0));
  };
  const keys = (e: KeyboardEvent) => {
    const last = points.length - 1;
    const to = e.key === "ArrowLeft" ? Math.max(0, (active ?? last + 1) - 1) : e.key === "ArrowRight" ? Math.min(last, (active ?? -1) + 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (e.key === "Escape") setActive(null);
    if (to === null) return;
    e.preventDefault();
    setActive(to);
  };

  const a = active !== null ? points[active] : undefined;
  return (
    <div
      ref={box}
      tabIndex={0}
      role="group"
      aria-label={`กราฟ${label} ${thDate(points[0].day)} ถึง ${thDate(points[points.length - 1].day)} ใช้ลูกศรซ้ายขวาเพื่อดูทีละวัน`}
      className="relative touch-pan-y rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sky-deep/50"
      style={{ height: H }}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerDown={(e) => pick(e.clientX)}
      onPointerLeave={() => setActive(null)}
      onKeyDown={keys}
      onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={H} aria-hidden className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line-2)" />
              <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="tnum fill-ink-2 text-xs">
                {high - low < 1000 && high >= 1000 ? t.toLocaleString("th-TH") : count(t)}
              </text>
            </g>
          ))}
          {a && <line x1={x(a.day)} x2={x(a.day)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--n-300)" />}
          <path d={points.map((p, i) => `${i ? "L" : "M"}${x(p.day)},${y(p.value)}`).join("")} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) =>
            // with many days only the last one and the one being read are marked
            points.length <= 31 || i === points.length - 1 || i === active ? (
              <circle key={p.day} cx={x(p.day)} cy={y(p.value)} r={i === active ? 6 : 4} fill="var(--viz-1)" stroke="#fff" strokeWidth={2} />
            ) : null,
          )}
          {named.map((i) => (
            <text key={i} x={x(points[i].day)} y={H - 8} textAnchor={i === points.length - 1 && points.length > 1 ? "end" : i === 0 && points.length > 1 ? "start" : "middle"} className="tnum fill-ink-2 text-xs">
              {thDate(points[i].day)}
            </text>
          ))}
        </svg>
      )}
      {a && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-sm shadow-lift"
          style={x(a.day) > width / 2 ? { right: width - x(a.day) + 12 } : { left: x(a.day) + 12 }}
        >
          <p className="text-xs text-ink-2">{thDate(a.day)}</p>
          <p>
            <span className="tnum font-semibold">{a.value.toLocaleString("th-TH")}</span> <span className="text-ink-2">{unit}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/** how much a number changed between two days, in words */
export function Change({ from, to, days, className }: { from: number; to: number; days: number; className?: string }) {
  const d = to - from;
  return (
    <span className={cn("text-sm", d > 0 ? "text-good" : "text-ink-2", className)}>
      {d === 0 ? "เท่าเดิม" : `${d > 0 ? "เพิ่ม" : "ลด"} ${Math.abs(d).toLocaleString("th-TH")}`} ใน {days} วัน
    </span>
  );
}

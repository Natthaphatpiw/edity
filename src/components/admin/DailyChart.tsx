"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

/**
 * Columns, one per day, with one or two stacked series that share one scale.
 * Hover or arrow keys pick a day; the readout lists every series for it. The numbers are also
 * in the table under the chart, so nothing is reachable only by hovering.
 */
export type Series = { key: string; label: string; color: string };

const H = 190;
const PAD = { top: 12, right: 8, bottom: 26, left: 48 };
const GAP = 2; // surface gap between stacked segments

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** a column whose top end is rounded (4px) and whose foot sits square on the baseline */
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

const dayLabel = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d}/${m}`;
};

export function DailyChart<R extends { day: string }>({
  rows,
  series,
  value,
  format,
  axisFormat,
  label,
}: {
  rows: R[];
  series: Series[];
  value: (row: R, key: string) => number;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  /** what the chart shows, for screen readers */
  label: string;
}) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const totals = useMemo(() => rows.map((r) => series.reduce((s, x) => s + Math.max(0, value(r, x.key)), 0)), [rows, series, value]);
  const max = niceMax(Math.max(0, ...totals));
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const band = rows.length ? plotW / rows.length : 0;
  const barW = Math.max(1, Math.min(24, band - GAP));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const fmtAxis = axisFormat ?? format;
  // a middle line whose label rounds to the same number as an end would read "0, 1, 1"
  const mid = fmtAxis(max / 2);
  const ticks = mid === fmtAxis(0) || mid === fmtAxis(max) ? [0, max] : [0, max / 2, max];
  // a handful of day labels, evenly spread, always including the last day
  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(plotW / 64))));

  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !rows.length) return;
    const i = Math.floor((clientX - r.left - PAD.left) / band);
    setActive(Math.min(rows.length - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (!rows.length) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, Math.max(0, (a ?? rows.length) + (e.key === "ArrowLeft" ? -1 : 1))));
    } else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(rows.length - 1);
    else if (e.key === "Escape") setActive(null);
  };

  // an empty frame with a 0 to 1 scale says nothing: say there is nothing yet
  if (rows.length && Math.max(0, ...totals) === 0) return <p className="rounded-2xl bg-n-100 px-4 py-6 text-sm text-ink-2">ยังไม่มีข้อมูลในช่วงนี้ กราฟจะขึ้นเมื่อมีวันแรกที่มีตัวเลข</p>;

  const a = active !== null ? rows[active] : null;
  const tipLeft = active !== null ? PAD.left + band * active + band / 2 : 0;

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
          {series.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div
        ref={box}
        className="relative rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-sky-deep/50"
        style={{ height: H }}
        tabIndex={0}
        role="group"
        aria-label={`${label} ใช้ลูกศรซ้ายขวาเพื่อดูทีละวัน`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {width > 0 && (
          <svg width={width} height={H} aria-hidden className="block">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line-2)" strokeWidth={1} />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-2 text-xs tnum">
                  {fmtAxis(t)}
                </text>
              </g>
            ))}
            {rows.map((r, i) => {
              const x = PAD.left + band * i + (band - barW) / 2;
              let base = 0;
              const parts = series
                .map((s) => ({ s, v: Math.max(0, value(r, s.key)) }))
                .filter((p) => p.v > 0);
              return (
                <g key={r.day} opacity={active === null || active === i ? 1 : 0.45}>
                  {parts.map((p, j) => {
                    const top = y(base + p.v);
                    const bottom = y(base) - (j > 0 ? GAP : 0);
                    base += p.v;
                    const h = Math.max(1, bottom - top);
                    const last = j === parts.length - 1;
                    return last ? (
                      <path key={p.s.key} d={topRounded(x, bottom - h, barW, h, 4)} fill={p.s.color} />
                    ) : (
                      <rect key={p.s.key} x={x} y={bottom - h} width={barW} height={h} fill={p.s.color} />
                    );
                  })}
                </g>
              );
            })}
            {rows.map((r, i) =>
              i % every === (rows.length - 1) % every ? (
                <text key={r.day} x={Math.min(width - 16, PAD.left + band * i + band / 2)} y={H - 8} textAnchor="middle" className="fill-ink-2 text-xs tnum">
                  {dayLabel(r.day)}
                </text>
              ) : null,
            )}
            {active !== null && (
              <line x1={tipLeft} x2={tipLeft} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--n-300)" strokeWidth={1} />
            )}
          </svg>
        )}
        {a && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-sm shadow-lift"
            // beside the hovered day, on whichever side has room
            style={tipLeft > width / 2 ? { right: width - tipLeft + 10 } : { left: tipLeft + 10 }}
          >
            <p className="text-xs text-ink-2">{new Date(`${a.day}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" })}</p>
            {series.map((s) => (
              <p key={s.key} className="mt-0.5 flex items-center gap-2">
                <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                <span className="tnum font-semibold">{format(value(a, s.key))}</span>
                <span className="text-ink-2">{s.label}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

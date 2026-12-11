/**
 * The tone curve: a smooth line through a few points that maps every input level to an output level.
 * The stage turns it into a 256-step lookup; the inspector draws the same line.
 */
import type { CurvePoint } from "./types";

export const STRAIGHT: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 1, y: 1 },
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** points in x order, inside 0..1, no two on the same x */
export function tidyCurve(points: CurvePoint[] | undefined): CurvePoint[] {
  const src = points && points.length >= 2 ? points : STRAIGHT;
  const out: CurvePoint[] = [];
  for (const p of [...src].sort((a, b) => a.x - b.x)) {
    const q = { x: clamp01(p.x), y: clamp01(p.y) };
    const last = out[out.length - 1];
    if (last && q.x - last.x < 0.004) continue;
    out.push(q);
  }
  return out.length >= 2 ? out : STRAIGHT;
}

export function isStraight(points: CurvePoint[] | undefined): boolean {
  if (!points || points.length < 2) return true;
  return points.every((p) => Math.abs(p.x - p.y) < 0.004);
}

/**
 * Builds y(x) through the points with monotone cubic interpolation (Fritsch and Carlson): the line
 * never overshoots between two points, so a curve that only rises never dips back down.
 */
export function curveFn(points: CurvePoint[] | undefined): (x: number) => number {
  const p = tidyCurve(points);
  const n = p.length;
  const dx: number[] = [],
    slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1].x - p[i].x);
    slope.push((p[i + 1].y - p[i].y) / dx[i]);
  }
  const m: number[] = new Array(n).fill(0);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / slope[i],
      b = m[i + 1] / slope[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * slope[i];
      m[i + 1] = t * b * slope[i];
    }
  }
  return (x: number) => {
    if (x <= p[0].x) return p[0].y;
    if (x >= p[n - 1].x) return p[n - 1].y;
    let i = 0;
    while (i < n - 2 && x > p[i + 1].x) i++;
    const h = dx[i];
    const t = (x - p[i].x) / h;
    const t2 = t * t,
      t3 = t2 * t;
    return clamp01((2 * t3 - 3 * t2 + 1) * p[i].y + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1].y + (t3 - t2) * h * m[i + 1]);
  };
}

/** 256 output levels, one per input level */
export function curveLut(points: CurvePoint[] | undefined): Uint8Array {
  const f = curveFn(points);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.round(f(i / 255) * 255);
  return lut;
}

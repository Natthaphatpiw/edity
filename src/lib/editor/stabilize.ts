// Camera shake: how far the picture jumped between two frames, and the steady path through those jumps.
// No browser API here; reading the frames of a file is in stabilize-run.ts.
import type { Stabilize } from "./types";

/** mean absolute difference between `cur` moved by (dx, dy) and `prev`, over the part both cover */
function difference(prev: Uint8Array, cur: Uint8Array, w: number, h: number, dx: number, dy: number, step: number, margin: number) {
  let sum = 0, count = 0;
  for (let y = margin; y < h - margin; y += step) {
    const row = y * w, moved = (y + dy) * w + dx;
    for (let x = margin; x < w - margin; x += step) {
      sum += Math.abs(prev[row + x] - cur[moved + x]);
      count++;
    }
  }
  return sum / count;
}

/**
 * Where the difference is lowest between three samples one apart, as an offset from the middle one (-0.5..0.5).
 * The difference of two pictures falls and rises in straight lines, so two lines of equal slope are fitted, not a curve.
 */
const lowest = (a: number, b: number, c: number) => {
  const d = Math.max(a, c) - b;
  return d > 1e-9 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0;
};

/**
 * How many pixels the picture moved from `prev` to `cur` (grey frames of w x h): [dx, dy, same], to a fraction of a pixel.
 * A positive dx means what was at x is now at x + dx. `same` is false when no position fits clearly better than the
 * others, which is what a cut to another shot looks like: the two frames are then not the same picture moved.
 */
export function shiftBetween(prev: Uint8Array, cur: Uint8Array, w: number, h: number, range = Math.round(Math.min(w, h) * 0.12)): [number, number, boolean] {
  let bx = 0, by = 0, best = Infinity, sum = 0, count = 0;
  // every second position first, then the ones around the best
  for (let dy = -range; dy <= range; dy += 2)
    for (let dx = -range; dx <= range; dx += 2) {
      const v = difference(prev, cur, w, h, dx, dy, 2, range + 1);
      sum += v;
      count++;
      if (v < best) {
        best = v;
        bx = dx;
        by = dy;
      }
    }
  const usual = sum / count;
  const cx = bx, cy = by;
  best = Infinity;
  for (let dy = cy - 1; dy <= cy + 1; dy++)
    for (let dx = cx - 1; dx <= cx + 1; dx++) {
      if (Math.abs(dx) > range || Math.abs(dy) > range) continue;
      const v = difference(prev, cur, w, h, dx, dy, 1, range + 1);
      if (v < best) {
        best = v;
        bx = dx;
        by = dy;
      }
    }
  const at = (dx: number, dy: number) => (Math.abs(dx) > range || Math.abs(dy) > range ? Infinity : difference(prev, cur, w, h, dx, dy, 1, range + 1));
  const l = at(bx - 1, by), r = at(bx + 1, by), u = at(bx, by - 1), d = at(bx, by + 1);
  const fx = Number.isFinite(l) && Number.isFinite(r) ? lowest(l, best, r) : 0;
  const fy = Number.isFinite(u) && Number.isFinite(d) ? lowest(u, best, d) : 0;
  return [bx + fx, by + fy, !(best > 10 && best > usual * 0.7)];
}

/** how long a stretch the path is smoothed over (seconds), and how far the window may move (share of the picture), per level */
const SMOOTH = [0.2, 0.45, 0.9];
const REACH = [0.03, 0.05, 0.08];

/**
 * From where the picture sat at each sample (x,y pairs as a share of the picture, running totals of the jumps),
 * the window that follows a steady path: null when the clip is steady already.
 */
export function steadyPath(positions: number[], rate: number, from: number, level: number): Stabilize | null {
  const n = positions.length / 2;
  const lv = Math.max(1, Math.min(3, Math.round(level)));
  if (n < 3) return null;
  const sigma = SMOOTH[lv - 1] * rate;
  const reach = REACH[lv - 1];
  const half = Math.ceil(sigma * 3);
  const weights = new Float64Array(half + 1);
  for (let k = 0; k <= half; k++) weights[k] = Math.exp(-0.5 * (k / sigma) ** 2);
  const path = new Array<number>(n * 2);
  let most = 0;
  for (let i = 0; i < n; i++)
    for (let axis = 0; axis < 2; axis++) {
      let sum = 0, total = 0;
      for (let k = -half; k <= half; k++) {
        // past either end the path is taken to go on as it was going
        const j = Math.max(0, Math.min(n - 1, i + k));
        const wgt = weights[Math.abs(k)];
        sum += positions[j * 2 + axis] * wgt;
        total += wgt;
      }
      const off = Math.max(-reach, Math.min(reach, positions[i * 2 + axis] - sum / total));
      path[i * 2 + axis] = Math.round(off * 1e4) / 1e4;
      most = Math.max(most, Math.abs(off));
    }
  if (most < 0.002) return null;
  return { level: lv, rate, from, path, zoom: Math.round((1 + 2 * most + 0.004) * 1e3) / 1e3 };
}

/**
 * The window's offset at a source second: [x, y] as a share of the picture. The path holds one place per frame of the
 * file, so the frame showing at that second is the one at or just before it; nothing is blended between two frames.
 */
export function steadyAt(s: Stabilize, sourceTime: number): [number, number] {
  const n = s.path.length >> 1;
  if (n === 0) return [0, 0];
  const i = Math.max(0, Math.min(n - 1, Math.floor((sourceTime - s.from) * s.rate + 0.05)));
  return [s.path[i * 2], s.path[i * 2 + 1]];
}

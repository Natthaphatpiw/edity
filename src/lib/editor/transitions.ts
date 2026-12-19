/**
 * Transitions between two clips. A transition belongs to the clip that comes in and runs over its
 * first seconds; when another picture clip ends exactly where it starts, that clip stays on screen
 * for those seconds (its footage simply goes on, or holds its last frame) and the two are mixed.
 * The preview, the exporter and the timeline all read the cuts from here.
 */
import type { Clip, ImageClip, Project, TransitionType, VideoClip } from "./types";
import { clipEnd } from "./types";
import { EASE } from "./easing";

export type PictureClip = VideoClip | ImageClip;
export const isPictureClip = (c: Clip): c is PictureClip => c.type === "video" || c.type === "image";

/** two clips meet when one ends within this many seconds of the other's start */
export const CUT_EPS = 1e-3;
export const TRANSITION_MIN = 0.1;
export const TRANSITION_MAX = 2;
export const TRANSITION_DEFAULT = 0.5;

/** a place on a row where one picture clip ends exactly where the next one starts */
export interface Cut {
  /** the clip going out */
  a: PictureClip;
  /** the clip coming in: the transition is stored on this one */
  b: PictureClip;
  /** timeline seconds */
  t: number;
}

interface CutInfo {
  cuts: Cut[];
  byIn: Map<string, Cut>;
  /** outgoing clip id -> the moment it finally leaves the screen */
  tails: Map<string, number>;
}

const cache = new WeakMap<Project, CutInfo>();

function info(p: Project): CutInfo {
  const hit = cache.get(p);
  if (hit) return hit;
  const rows = new Map<string, PictureClip[]>();
  for (const c of p.clips) {
    if (!isPictureClip(c)) continue;
    const row = rows.get(c.trackId);
    if (row) row.push(c);
    else rows.set(c.trackId, [c]);
  }
  const out: CutInfo = { cuts: [], byIn: new Map(), tails: new Map() };
  for (const row of rows.values()) {
    row.sort((x, y) => x.start - y.start);
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1],
        b = row[i];
      if (Math.abs(clipEnd(a) - b.start) > CUT_EPS) continue;
      const cut = { a, b, t: b.start };
      out.cuts.push(cut);
      out.byIn.set(b.id, cut);
      const span = transitionSpan(b);
      if (span > 0) out.tails.set(a.id, b.start + span);
    }
  }
  out.cuts.sort((x, y) => x.t - y.t);
  cache.set(p, out);
  return out;
}

/** every cut of the project, earliest first */
export const cutsOf = (p: Project): Cut[] => info(p).cuts;

/** the cut a clip comes in through, if a clip ends right where it starts */
export const cutInto = (p: Project, clipId: string): Cut | undefined => info(p).byIn.get(clipId);

/** how long the transition into a clip is on screen: its length, but never past the clip itself */
export function transitionSpan(b: PictureClip): number {
  const tr = b.transition;
  if (!tr || tr.type === "none" || !(tr.duration > 0)) return 0;
  return Math.min(tr.duration, b.duration);
}

/** when a clip finally leaves the screen: its end, or the end of the transition into the clip after it */
export const shownUntil = (p: Project, c: Clip): number => info(p).tails.get(c.id) ?? clipEnd(c);

/** the longest a transition into `b` may be */
export const maxTransition = (b: PictureClip): number => Math.max(TRANSITION_MIN, Math.min(TRANSITION_MAX, Math.floor(b.duration * 20) / 20));

/** the cut nearest to a moment (for "put it on the cut I am looking at") */
export function nearestCut(p: Project, t: number, trackId?: string): Cut | undefined {
  let best: Cut | undefined;
  for (const c of cutsOf(p)) {
    if (trackId && c.b.trackId !== trackId) continue;
    if (!best || Math.abs(c.t - t) < Math.abs(best.t - t)) best = c;
  }
  return best;
}

/* ------------------------------ drawing ------------------------------ */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface MixOptions {
  /** the point scaling and turning happen around, px (the frame's centre on the main row) */
  px: number;
  py: number;
  /** output size relative to 1080 (blur is given in px at 1080) */
  k: number;
  blendA?: GlobalCompositeOperation | null;
  blendB?: GlobalCompositeOperation | null;
}

interface Place {
  alpha?: number;
  dx?: number;
  dy?: number;
  scale?: number;
  /** degrees */
  rot?: number;
  /** px at 1080 */
  blur?: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeIn = EASE.in;
const easeOut = EASE.out;
const easeInOut = EASE["in-out"];

/**
 * Mixes the outgoing picture `a` (null when nothing goes out: the clip then comes in over what is
 * already drawn) and the incoming picture `b`, both full frames of W x H, at progress `p` (0..1).
 */
export function drawTransition(ctx: Ctx, type: TransitionType, p: number, a: CanvasImageSource | null, b: CanvasImageSource, W: number, H: number, o: MixOptions) {
  const put = (src: CanvasImageSource | null, blend: GlobalCompositeOperation | null | undefined, pl: Place = {}) => {
    if (!src) return;
    const alpha = clamp01(pl.alpha ?? 1);
    if (alpha <= 0.002) return;
    const blur = (pl.blur ?? 0) * o.k;
    // a blurred frame goes soft and see-through at its edges; a little extra size hides that
    const scale = (pl.scale ?? 1) * (blur > 0.2 ? 1 + (blur * 3) / Math.min(W, H) : 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (blend) ctx.globalCompositeOperation = blend;
    if (blur > 0.2) ctx.filter = `blur(${blur.toFixed(2)}px)`;
    if (pl.dx || pl.dy) ctx.translate(pl.dx ?? 0, pl.dy ?? 0);
    if (scale !== 1 || pl.rot) {
      ctx.translate(o.px, o.py);
      if (pl.rot) ctx.rotate((pl.rot * Math.PI) / 180);
      ctx.scale(scale, scale);
      ctx.translate(-o.px, -o.py);
    }
    ctx.drawImage(src, 0, 0, W, H);
    ctx.restore();
  };
  const A = (pl?: Place) => put(a, o.blendA, pl);
  const B = (pl?: Place) => put(b, o.blendB, pl);
  const fill = (colour: string, alpha: number) => {
    if (alpha <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };
  /** draws B only inside a shape */
  const reveal = (shape: () => void) => {
    A();
    ctx.save();
    ctx.beginPath();
    shape();
    ctx.clip();
    B();
    ctx.restore();
  };

  const e = easeInOut(p);
  const out = easeOut(p);
  const inn = easeIn(p);
  const hump = Math.sin(Math.PI * clamp01(p));

  switch (type) {
    case "fade":
      A();
      B({ alpha: e });
      break;
    case "dip-black":
    case "dip-white": {
      // with nothing going out there is no first half: the clip rises out of the colour
      const q = a ? p : 0.5 + p / 2;
      const colour = type === "dip-black" ? "#000" : "#fff";
      if (q < 0.5) {
        A();
        fill(colour, easeInOut(q * 2));
      } else {
        B();
        fill(colour, 1 - easeInOut((q - 0.5) * 2));
      }
      break;
    }
    case "flash": {
      const q = a ? p : 0.3 + 0.7 * p;
      if (q < 0.3) {
        A();
        fill("#fff", Math.pow(q / 0.3, 2));
      } else {
        B();
        fill("#fff", Math.pow(1 - (q - 0.3) / 0.7, 2));
      }
      break;
    }
    case "slide-left":
      A({ dx: -out * W });
      B({ dx: (1 - out) * W });
      break;
    case "slide-right":
      A({ dx: out * W });
      B({ dx: -(1 - out) * W });
      break;
    case "slide-up":
      A({ dy: -out * H });
      B({ dy: (1 - out) * H });
      break;
    case "slide-down":
      A({ dy: out * H });
      B({ dy: -(1 - out) * H });
      break;
    case "whip":
      if (a) {
        A({ dx: -e * W, blur: 26 * hump });
        B({ dx: (1 - e) * W, blur: 26 * hump });
      } else B({ dx: (1 - out) * W * 0.5, blur: 26 * (1 - p) });
      break;
    case "zoom":
      if (a) {
        A({ scale: 1 + 1.2 * inn, blur: 14 * hump });
        B({ scale: 0.5 + 0.5 * out, alpha: (p - 0.1) / 0.4, blur: 14 * hump });
      } else B({ scale: 1 + 0.35 * (1 - out), blur: 14 * (1 - p) });
      break;
    case "zoom-out":
      if (a) {
        B({ scale: 1 + 1.2 * (1 - out), blur: 14 * hump });
        A({ scale: 1 - 0.5 * inn, alpha: 1 - (p - 0.45) / 0.4, blur: 14 * hump });
      } else B({ scale: 0.7 + 0.3 * out, alpha: e });
      break;
    case "spin":
      A({ rot: 90 * inn, scale: 1 + 0.8 * inn, blur: 12 * hump });
      B({ rot: -90 * (1 - out), scale: 1 + 0.8 * (1 - out), alpha: a ? (p - 0.2) / 0.4 : e, blur: 12 * hump });
      break;
    case "blur":
      A({ blur: 30 * p });
      B({ alpha: a ? e : 1, blur: 30 * (1 - p) });
      break;
    case "wipe-right":
      reveal(() => ctx.rect(0, 0, W * e, H));
      break;
    case "wipe-left":
      reveal(() => ctx.rect(W * (1 - e), 0, W * e, H));
      break;
    case "wipe-down":
      reveal(() => ctx.rect(0, 0, W, H * e));
      break;
    case "wipe-up":
      reveal(() => ctx.rect(0, H * (1 - e), W, H * e));
      break;
    case "circle": {
      const r = Math.hypot(Math.max(o.px, W - o.px), Math.max(o.py, H - o.py));
      reveal(() => ctx.arc(o.px, o.py, Math.max(0.5, e * r), 0, Math.PI * 2));
      break;
    }
    case "shake": {
      const pl: Place = { dx: Math.sin(p * 38) * 0.035 * W * hump, dy: Math.cos(p * 31) * 0.02 * H * hump, scale: 1 + 0.08 * hump, blur: 10 * hump };
      if (a && p < 0.5) A(pl);
      else B(pl);
      break;
    }
    default:
      B();
  }
}

/**
 * The compositor. ONE render path for preview and export:
 *   renderFrame(ctx, project, t, sources) draws the frame at timeline time t.
 * Preview feeds it <video> elements; export feeds it frame-accurate decoded canvases.
 */
import type {
  ClipAnimation,
  CropRect,
  EffectClip,
  FilterSettings,
  ImageClip,
  LoopMotion,
  Project,
  StickerClip,
  TextClip,
  Transform,
  VideoClip,
  ZoomKey,
} from "./types";
import { clipEnd } from "./types";
import { sourceTimeAt } from "./ops";
import { transformAt } from "./keyframes";
import { needsStage, runStage, type StageResult } from "./stage";
import { cutInto, drawTransition, type PictureClip } from "./transitions";
import { steadyAt } from "./stabilize";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export interface Drawable {
  src: CanvasImageSource;
  w: number;
  h: number;
}

export interface FrameSources {
  video: (clip: VideoClip, sourceTime: number) => Drawable | null;
  image: (assetId: string, clip?: ImageClip) => Drawable | null;
}

export interface LayoutBox {
  clipId: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
}

export interface RenderOptions {
  width: number;
  height: number;
  /** font key -> CSS font-family string */
  fonts: Record<string, string>;
  sources: FrameSources;
  /** scratch canvas for effect passes (same size as output) */
  scratch?: AnyCanvas;
  /** filled with hit-test boxes of visible visual clips (top-most last) */
  layout?: LayoutBox[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOutBack = (p: number) => {
  const c1 = 1.70158,
    c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};

const easeOutBounce = (p: number) => {
  const n1 = 7.5625,
    d1 = 2.75;
  if (p < 1 / d1) return n1 * p * p;
  if (p < 2 / d1) return n1 * (p -= 1.5 / d1) * p + 0.75;
  if (p < 2.5 / d1) return n1 * (p -= 2.25 / d1) * p + 0.9375;
  return n1 * (p -= 2.625 / d1) * p + 0.984375;
};

interface AnimState {
  alpha: number;
  /** extra rotation in degrees (swing-in, sway, wiggle, spin) */
  rot: number;
  /** word-pop progress 0..1 (< 1 while animating in) */
  wordPop: number;
  dx: number;
  dy: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  reveal: number; // typewriter 0..1
  letterPop: number; // letter-pop progress 0..1 (< 1 while animating in)
  wave: number; // wave per-grapheme progress 0..1 (< 1 while animating in)
  extraTracking: number; // tracking-in extra letter spacing (px at 1080 ref)
  wipe: number; // 0..1 visible fraction from the left
  split: number; // 0..1 visible fraction expanding from horizontal center
  glitch: number; // 0..1 RGB chromatic offset intensity
  blur: number;
}

function baseAnim(): AnimState {
  return {
    alpha: 1,
    rot: 0,
    wordPop: 1,
    dx: 0,
    dy: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    reveal: 1,
    letterPop: 1,
    wave: 1,
    extraTracking: 0,
    wipe: 1,
    split: 1,
    glitch: 0,
    blur: 0,
  };
}

function applyAnim(s: AnimState, a: ClipAnimation | undefined, p: number, W: number, H: number, dir: "in" | "out") {
  if (!a || a.type === "none" || p >= 1) return;
  const cp = clamp01(p);
  const e = easeOut(cp);
  switch (a.type) {
    case "fade":
      s.alpha *= e;
      break;
    case "pop":
      s.scale *= dir === "in" ? Math.max(0.01, 0.3 + 0.7 * easeOutBack(cp)) : 0.5 + 0.5 * e;
      s.alpha *= Math.min(1, cp * 3);
      break;
    case "letter-pop":
      if (dir === "in") s.letterPop = cp;
      else s.alpha *= e;
      break;
    case "tracking-in":
      if (dir === "in") {
        s.extraTracking += (1 - e) * 34;
        s.alpha *= Math.min(1, e * 1.25);
      } else {
        s.extraTracking += (1 - e) * 18;
        s.alpha *= e;
      }
      break;
    case "slide-up":
      s.dy += (1 - e) * 0.12 * H * (dir === "in" ? 1 : -1);
      s.alpha *= e;
      break;
    case "slide-down":
      s.dy -= (1 - e) * 0.12 * H * (dir === "in" ? 1 : -1);
      s.alpha *= e;
      break;
    case "slide-left":
      s.dx += (1 - e) * 0.25 * W * (dir === "in" ? 1 : -1);
      s.alpha *= e;
      break;
    case "slide-right":
      s.dx -= (1 - e) * 0.25 * W * (dir === "in" ? 1 : -1);
      s.alpha *= e;
      break;
    case "zoom-in":
      s.scale *= 0.6 + 0.4 * e;
      s.alpha *= e;
      break;
    case "zoom-out":
      s.scale *= 1.4 - 0.4 * e;
      s.alpha *= e;
      break;
    case "typewriter":
      if (dir === "in") s.reveal = clamp01(p);
      else s.alpha *= e;
      break;
    case "bounce":
      s.scale *= 1 + Math.sin(p * Math.PI * 2.5) * (1 - p) * 0.3;
      s.alpha *= Math.min(1, p * 4);
      break;
    case "wipe":
      s.wipe = e;
      break;
    case "word-pop":
      if (dir === "in") s.wordPop = cp;
      else s.alpha *= e;
      break;
    case "swing":
      if (dir === "in") {
        // a hanging sign settling: big tilt that rings down
        s.rot += -22 * Math.cos(cp * Math.PI * 2.6) * Math.pow(1 - cp, 1.6);
        s.scale *= 0.86 + 0.14 * e;
        s.alpha *= Math.min(1, cp * 4);
      } else {
        s.rot += 14 * (1 - e);
        s.alpha *= e;
      }
      break;
    case "drop":
      if (dir === "in") {
        s.dy -= (1 - easeOutBounce(cp)) * 0.16 * H;
        s.alpha *= Math.min(1, cp * 5);
      } else {
        s.dy += (1 - e) * 0.08 * H;
        s.alpha *= e;
      }
      break;
    case "blur-in":
      s.blur += (1 - e) * 22;
      s.alpha *= Math.min(1, e * 1.4);
      if (dir === "in") s.scale *= 1.08 - 0.08 * e;
      break;
    case "rise-blur":
      s.dy += (1 - e) * 0.065 * H * (dir === "in" ? 1 : -1);
      s.blur += (1 - e) * 14;
      s.alpha *= Math.min(1, e * 1.3);
      break;
    case "elastic": {
      const el = cp === 0 ? 0 : cp === 1 ? 1 : Math.pow(2, -9 * cp) * Math.sin((cp * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
      s.scale *= dir === "in" ? Math.max(0.05, 0.2 + 0.8 * el) : 0.4 + 0.6 * e;
      s.alpha *= Math.min(1, cp * 4);
      break;
    }
    case "stamp":
      if (dir === "in") {
        const hit = Math.min(1, cp / 0.55);
        const recoil = cp > 0.55 ? Math.sin(((cp - 0.55) / 0.45) * Math.PI) * 0.08 : 0;
        s.scale *= 2.15 - 1.15 * easeOut(hit) - recoil;
        s.alpha *= Math.min(1, cp * 5);
        s.blur += (1 - easeOut(hit)) * 10;
      } else {
        s.scale *= 1 + (1 - e) * 0.5;
        s.alpha *= e;
      }
      break;
    case "scale-bounce":
      if (dir === "in") {
        const b = easeOutBounce(cp);
        const squash = Math.sin(cp * Math.PI * 2) * (1 - cp) * 0.16;
        s.scale *= Math.max(0.05, 0.2 + 0.8 * b);
        s.scaleX *= 1 + squash;
        s.scaleY *= 1 - squash * 0.7;
        s.alpha *= Math.min(1, cp * 4);
      } else {
        s.scale *= 0.4 + 0.6 * e;
        s.alpha *= e;
      }
      break;
    case "wave":
      if (dir === "in") s.wave = cp;
      else s.alpha *= e;
      break;
    case "split-in":
      s.split = e;
      s.alpha *= Math.min(1, e * 1.4);
      break;
    case "flip-in":
      s.scaleY *= Math.max(0.02, e);
      s.dy += (1 - e) * 0.03 * H * (dir === "in" ? 1 : -1);
      s.alpha *= Math.min(1, cp * 2.4);
      break;
    case "glitch-in":
      if (dir === "in") {
        s.glitch = 1 - cp;
        s.dx += Math.sin(cp * 48) * (1 - cp) * 0.022 * W;
        s.dy += Math.cos(cp * 37) * (1 - cp) * 0.008 * H;
        s.alpha *= cp < 0.12 ? 0.35 : cp < 0.22 ? 1 : cp < 0.3 ? 0.55 : 1;
      } else {
        s.dx += Math.sin(cp * 36) * (1 - cp) * 0.018 * W;
        s.alpha *= e;
      }
      break;
    case "shake-in":
      s.dx += Math.sin(cp * Math.PI * 5) * (1 - cp) * 0.026 * W;
      s.rot += Math.sin(cp * Math.PI * 5) * (1 - cp) * 4.5;
      s.alpha *= Math.min(1, cp * 4.5);
      break;
  }
}

/** continuous movement while the clip is on screen (starts from rest at the clip start) */
function applyMotion(s: AnimState, m: LoopMotion | undefined, lt: number, W: number, H: number) {
  if (!m || m.type === "none" || m.amount <= 0) return;
  const a = Math.min(1, m.amount);
  const ph = 2 * Math.PI * Math.max(0.02, m.speed) * Math.max(0, lt);
  // ease the movement in over the first 0.4 s so it never jumps
  const ramp = Math.min(1, lt / 0.4);
  switch (m.type) {
    case "float":
      s.dy += Math.sin(ph) * a * 0.014 * H * ramp;
      break;
    case "sway":
      s.rot += Math.sin(ph) * a * 9 * ramp;
      break;
    case "pulse":
      s.scale *= 1 + a * 0.07 * (0.5 - 0.5 * Math.cos(ph)) * ramp;
      break;
    case "heartbeat": {
      const cyc = (Math.max(0.02, m.speed) * Math.max(0, lt)) % 1;
      const beat1 = cyc < 0.18 ? Math.sin((cyc / 0.18) * Math.PI) : 0;
      const beat2 = cyc >= 0.24 && cyc < 0.42 ? Math.sin(((cyc - 0.24) / 0.18) * Math.PI) * 0.72 : 0;
      s.scale *= 1 + a * 0.11 * Math.max(beat1, beat2) * ramp;
      break;
    }
    case "wiggle":
      s.rot += Math.sin(ph) * a * 6 * ramp;
      s.dx += Math.sin(ph * 1.37 + 1) * a * 0.005 * W * ramp;
      break;
    case "jitter": {
      const tick = Math.floor(Math.max(0, lt) * Math.max(1, m.speed * 2));
      const jx = Math.sin(tick * 12.9898) * 43758.5453;
      const jy = Math.sin(tick * 78.233 + 1.7) * 43758.5453;
      const jr = Math.sin(tick * 39.425 + 3.1) * 43758.5453;
      s.dx += ((jx - Math.floor(jx)) * 2 - 1) * a * 0.004 * W * ramp;
      s.dy += ((jy - Math.floor(jy)) * 2 - 1) * a * 0.004 * H * ramp;
      s.rot += ((jr - Math.floor(jr)) * 2 - 1) * a * 2.8 * ramp;
      break;
    }
    case "spin":
      s.rot += (360 * Math.max(0.02, m.speed) * Math.max(0, lt) * Math.max(0.3, a)) % 360;
      break;
  }
}

function clipAnimState(
  c: { start: number; duration: number; animationIn?: ClipAnimation; animationOut?: ClipAnimation; motion?: LoopMotion },
  t: number,
  W: number,
  H: number,
) {
  const s = baseAnim();
  const lt = t - c.start;
  if (c.animationIn && c.animationIn.duration > 0) applyAnim(s, c.animationIn, lt / c.animationIn.duration, W, H, "in");
  if (c.animationOut && c.animationOut.duration > 0) applyAnim(s, c.animationOut, (c.duration - lt) / c.animationOut.duration, W, H, "out");
  applyMotion(s, c.motion, lt, W, H);
  return s;
}

function zoomAt(keys: ZoomKey[] | undefined, lt: number) {
  if (!keys || keys.length === 0) return null;
  const ks = [...keys].sort((a, b) => a.t - b.t);
  if (lt <= ks[0].t) return ks[0];
  const last = ks[ks.length - 1];
  if (lt >= last.t) return last;
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i],
      b = ks[i + 1];
    if (lt >= a.t && lt <= b.t) {
      const p = easeInOut((lt - a.t) / Math.max(1e-3, b.t - a.t));
      return { t: lt, scale: a.scale + (b.scale - a.scale) * p, x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
  }
  return last;
}

function filterString(f: FilterSettings | undefined, extraBlur: number, k: number) {
  const parts: string[] = [];
  if (f) {
    if (f.brightness !== 1) parts.push(`brightness(${f.brightness})`);
    if (f.contrast !== 1) parts.push(`contrast(${f.contrast})`);
    if (f.saturation !== 1) parts.push(`saturate(${f.saturation})`);
    if (f.hue) parts.push(`hue-rotate(${f.hue}deg)`);
  }
  const blur = ((f?.blur ?? 0) + extraBlur) * k;
  if (blur > 0.3) parts.push(`blur(${blur.toFixed(1)}px)`);
  return parts.length ? parts.join(" ") : "none";
}

/**
 * A still with one look on it, drawn by the same steps a clip's look takes in the export, so a sample tile
 * looks the way the video will. The picture covers the canvas.
 */
export function paintLook(ctx: Ctx, src: CanvasImageSource, sw: number, sh: number, f: FilterSettings, k = 1) {
  const W = ctx.canvas.width,
    H = ctx.canvas.height;
  const { w, h } = fitRect(sw, sh, W, H, "cover");
  ctx.save();
  ctx.filter = filterString(f, 0, k);
  ctx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
  ctx.restore();
  drawTone(ctx, f, 0, 0, W, H);
}

function drawTone(ctx: Ctx, f: FilterSettings | undefined, x: number, y: number, w: number, h: number) {
  if (!f) return;
  if (Math.abs(f.temperature) > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha *= Math.min(0.9, Math.abs(f.temperature) * 0.9);
    ctx.fillStyle = f.temperature > 0 ? "#ff8a2a" : "#2a7bff";
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  const tint = f.tint ?? 0;
  if (Math.abs(tint) > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha *= Math.min(0.8, Math.abs(tint) * 0.8);
    ctx.fillStyle = tint > 0 ? "#ff4fd8" : "#3fd66b";
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  const fade = f.fade ?? 0;
  if (fade > 0.01) {
    // screen with a dark grey: lifts the blacks, leaves the whites where they are
    const v = Math.round(Math.min(1, fade) * 0.34 * 255);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  if (f.vignette > 0.01) {
    ctx.save();
    const g = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.25, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${Math.min(0.9, f.vignette)})`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
}

function fitRect(sw: number, sh: number, W: number, H: number, fit: "cover" | "contain") {
  const s = fit === "cover" ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
  return { w: sw * s, h: sh * s };
}

/** the part of a source picture left after a crop, in source pixels */
function cropBox(d: Drawable, crop: CropRect | undefined) {
  if (!crop) return { sx: 0, sy: 0, sw: d.w, sh: d.h };
  const l = clamp01(crop.left),
    t = clamp01(crop.top);
  const sw = Math.max(0.05, 1 - l - clamp01(crop.right)) * d.w;
  const sh = Math.max(0.05, 1 - t - clamp01(crop.bottom)) * d.h;
  return { sx: Math.min(l * d.w, d.w - sw), sy: Math.min(t * d.h, d.h - sh), sw, sh };
}

/** a framed picture needs its crop and mirror baked in, so the frame itself stays the right way round */
const bakeCache = new Map<string, Drawable>();
function baked(d: Drawable, crop: CropRect | undefined, flipH: boolean, flipV: boolean): Drawable {
  if (!crop && !flipH && !flipV) return d;
  const b = cropBox(d, crop);
  const key = `${srcKey(d.src)}:${b.sx.toFixed(1)},${b.sy.toFixed(1)},${b.sw.toFixed(1)},${b.sh.toFixed(1)}:${flipH ? 1 : 0}${flipV ? 1 : 0}`;
  const hit = bakeCache.get(key);
  if (hit) return hit;
  const cv = makeCanvas(b.sw, b.sh);
  const g = cv.getContext("2d") as Ctx;
  g.translate(flipH ? cv.width : 0, flipV ? cv.height : 0);
  g.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  g.drawImage(d.src, b.sx, b.sy, b.sw, b.sh, 0, 0, cv.width, cv.height);
  const out: Drawable = { src: cv as CanvasImageSource, w: cv.width, h: cv.height };
  bakeCache.set(key, out);
  if (bakeCache.size > 24) bakeCache.delete(bakeCache.keys().next().value as string);
  return out;
}

const hasTone = (f: FilterSettings | undefined) =>
  !!f && (Math.abs(f.temperature) > 0.01 || f.vignette > 0.01 || Math.abs(f.tint ?? 0) > 0.01 || (f.fade ?? 0) > 0.01);

/** one spare frame-sized canvas: a blended clip with colour overlays is finished here first, then mixed in */
let layerCanvas: Canvasish | null = null;
function layerFor(W: number, H: number) {
  if (!layerCanvas || layerCanvas.width !== W || layerCanvas.height !== H) layerCanvas = makeCanvas(W, H);
  const g = layerCanvas.getContext("2d") as Ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.filter = "none";
  g.clearRect(0, 0, W, H);
  return { canvas: layerCanvas, g };
}

function drawMedia(
  ctx: Ctx,
  project: Project,
  c: VideoClip | ImageClip,
  src: Drawable,
  t: number,
  W: number,
  H: number,
  isMain: boolean,
  layout?: LayoutBox[],
  /**
   * `plain`: drawn onto a layer of its own for a transition, so its blend mode waits until the layer is put down.
   * `at`: the moment its animation, keyframes and zoom are read at (a clip going out is past its end; it holds its last pose).
   */
  opts?: { plain?: boolean; at?: number },
) {
  const k = Math.min(W, H) / 1080;
  const te = opts?.at ?? t;
  const anim = clipAnimState(c, te, W, H);
  const tr: Transform = transformAt(c, te - c.start);
  const frame = !isMain ? (c.frame ?? "none") : "none";
  const isVid = c.type === "video";
  // framed pictures get crop and mirror baked into the picture; plain ones and live video frames crop as drawn
  let d = frame === "none" || isVid ? src : baked(src, c.crop, !!c.flipH, !!c.flipV);
  let box = frame === "none" || isVid ? cropBox(d, c.crop) : { sx: 0, sy: 0, sw: d.w, sh: d.h };
  if (c.type === "video" && c.stabilize?.path?.length) {
    // shake taken out: the picture is enlarged a little and the window on it follows the camera's jumps
    const [ox, oy] = steadyAt(c.stabilize, sourceTimeAt(c, t));
    const zoomIn = Math.max(1, c.stabilize.zoom);
    const sw = box.sw / zoomIn, sh = box.sh / zoomIn;
    box = {
      sx: Math.max(box.sx, Math.min(box.sx + box.sw - sw, box.sx + (box.sw - sw) / 2 + ox * box.sw)),
      sy: Math.max(box.sy, Math.min(box.sy + box.sh - sh, box.sy + (box.sh - sh) / 2 + oy * box.sh)),
      sw,
      sh,
    };
  }
  const { w, h } = fitRect(box.sw, box.sh, W, H, c.fit);
  const z = zoomAt(c.zoom, te - c.start);

  // Per-pixel work (curve, colour families, green screen, mask…) happens first, on the cropped picture.
  // Its result is then drawn like any other picture, with the colour settings already inside it.
  let filter: FilterSettings | undefined = c.filter;
  if (needsStage(c)) {
    const onScreen = w * tr.scale * anim.scale * (z?.scale ?? 1);
    const outW = Math.max(16, Math.min(box.sw, onScreen));
    // framed pictures have never taken warmth, tint, fade or vignette; the stage keeps it that way
    const graded = frame === "none" || !c.filter ? c.filter : { ...c.filter, temperature: 0, tint: 0, fade: 0, vignette: 0 };
    const job = { filter: graded, chroma: c.chroma, mask: c.mask, time: t };
    const staged =
      frame === "none"
        ? runStage(d.src, d.w, d.h, box, outW, (outW * box.sh) / box.sw, job)
        : stagedCopy(c.id, d, box, outW, (outW * box.sh) / box.sw, job);
    if (staged) {
      d = { src: staged.canvas as CanvasImageSource, w: staged.w, h: staged.h };
      box = { sx: 0, sy: 0, sw: staged.w, sh: staged.h };
      filter = { preset: "none", brightness: 1, contrast: 1, saturation: 1, temperature: 0, vignette: 0, blur: c.filter?.blur ?? 0 };
    }
  }

  // blurred background fill for letterboxed main footage
  if (isMain && c.fit === "contain" && project.background === "blur") {
    const cover = fitRect(box.sw, box.sh, W, H, "cover");
    ctx.save();
    ctx.filter = `blur(${30 * k}px) brightness(0.75)`;
    ctx.drawImage(d.src, box.sx, box.sy, box.sw, box.sh, (W - cover.w) / 2 - 20, (H - cover.h) / 2 - 20, cover.w + 40, cover.h + 40);
    ctx.restore();
  }

  const blend = !opts?.plain && c.blend && c.blend !== "normal" ? c.blend : null;
  const alpha = clamp01(tr.opacity * anim.alpha);
  // colour overlays are drawn over the clip's rectangle, so a blended clip is finished on its own layer first
  const layer = blend && hasTone(filter) ? layerFor(W, H) : null;
  const g = layer ? layer.g : ctx;

  g.save();
  if (z && z.scale !== 1) {
    g.translate(z.x * W, z.y * H);
    g.scale(z.scale, z.scale);
    g.translate(-z.x * W, -z.y * H);
  }
  const cx = tr.x * W + anim.dx;
  const cy = tr.y * H + anim.dy;
  g.translate(cx, cy);
  g.rotate(((tr.rotation + anim.rot) * Math.PI) / 180);
  const sc = tr.scale * anim.scale;
  g.scale(sc * anim.scaleX, sc * anim.scaleY);
  g.globalAlpha = layer ? 1 : alpha;
  if (blend && !layer) g.globalCompositeOperation = blend;
  if (anim.wipe < 1) {
    g.beginPath();
    const fp = frame !== "none" ? Math.min(w, h) * 0.12 : 0;
    g.rect(-w / 2 - fp, -h / 2 - fp, (w + fp * 2) * anim.wipe, h + fp * 4);
    g.clip();
  } else if (anim.split < 1) {
    g.beginPath();
    const fp = frame !== "none" ? Math.min(w, h) * 0.12 : 0;
    const sw = (w + fp * 2) * anim.split;
    g.rect(-sw / 2, -h / 2 - fp, sw, h + fp * 4);
    g.clip();
  }
  if (frame === "none") {
    g.filter = filterString(filter, anim.blur, k);
    if (c.flipH || c.flipV) {
      g.save();
      g.scale(c.flipH ? -1 : 1, c.flipV ? -1 : 1);
      g.drawImage(d.src, box.sx, box.sy, box.sw, box.sh, -w / 2, -h / 2, w, h);
      g.restore();
    } else g.drawImage(d.src, box.sx, box.sy, box.sw, box.sh, -w / 2, -h / 2, w, h);
    g.filter = "none";
    drawTone(g, filter, -w / 2, -h / 2, w, h);
  } else {
    // frame thickness stays the same on screen whatever the picture/video's scale
    drawFramed(g, d, w, h, frame, k / Math.max(0.05, tr.scale), c.id, filterString(filter, anim.blur, k), {
      box,
      isVideo: isVid,
      flipH: isVid ? !!c.flipH : false,
      flipV: isVid ? !!c.flipV : false,
    });
  }
  g.restore();

  if (layer && blend) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = blend;
    ctx.drawImage(layer.canvas as CanvasImageSource, 0, 0);
    ctx.restore();
  }

  layout?.push({ clipId: c.id, cx, cy, w: Math.min(w * sc, W * 4), h: Math.min(h * sc, H * 4), rotation: tr.rotation });
}

/**
 * Framed pictures are cached by the canvas they are cut from, so a staged one gets a canvas of its own,
 * remade only when the picture, its size or its settings change (or the grain moves on).
 */
const stagedCopies = new Map<string, { key: string; out: StageResult }>();
function stagedCopy(
  id: string,
  d: Drawable,
  box: { sx: number; sy: number; sw: number; sh: number },
  outW: number,
  outH: number,
  job: Parameters<typeof runStage>[6],
): StageResult | null {
  const key = JSON.stringify([srcKey(d.src), Math.round(outW), Math.round(outH), job.filter, job.chroma, job.mask, job.filter?.grain ? Math.floor(job.time * 24) : 0]);
  const hit = stagedCopies.get(id);
  if (hit && hit.key === key) return hit.out;
  const staged = runStage(d.src, d.w, d.h, box, outW, outH, job);
  if (!staged) return null;
  const cv = makeCanvas(staged.w, staged.h);
  (cv.getContext("2d") as Ctx).drawImage(staged.canvas as CanvasImageSource, 0, 0, staged.w, staged.h, 0, 0, staged.w, staged.h);
  const out: StageResult = { canvas: cv, w: staged.w, h: staged.h };
  stagedCopies.delete(id);
  stagedCopies.set(id, { key, out });
  if (stagedCopies.size > 12) stagedCopies.delete(stagedCopies.keys().next().value as string);
  return out;
}

/* ------------------------------ framed pictures ------------------------------ */

type Canvasish = HTMLCanvasElement | OffscreenCanvas;
function makeCanvas(w: number, h: number): Canvasish {
  const cw = Math.max(1, Math.ceil(w)),
    ch = Math.max(1, Math.ceil(h));
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(cw, ch);
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  return c;
}

/** die-cut sticker: the picture with a white border that follows its outline (cached per picture + size) */
const cutCache = new Map<string, { canvas: Canvasish; pad: number }>();
const srcIds = new WeakMap<object, number>();
let nextSrcId = 1;
function srcKey(src: CanvasImageSource) {
  const o = src as unknown as object;
  let id = srcIds.get(o);
  if (!id) {
    id = nextSrcId++;
    srcIds.set(o, id);
  }
  return id;
}
function dieCut(d: Drawable, w: number, h: number, border: number) {
  const key = `${srcKey(d.src)}:${Math.round(w)}x${Math.round(h)}:${Math.round(border)}`;
  const hit = cutCache.get(key);
  if (hit) return hit;
  const pad = Math.ceil(border + 2);
  const cv = makeCanvas(w + pad * 2, h + pad * 2);
  const g = cv.getContext("2d") as Ctx;
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.drawImage(d.src, pad + Math.cos(a) * border, pad + Math.sin(a) * border, w, h);
  }
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = "source-over";
  g.drawImage(d.src, pad, pad, w, h);
  const out = { canvas: cv, pad };
  cutCache.set(key, out);
  if (cutCache.size > 40) cutCache.delete(cutCache.keys().next().value as string);
  return out;
}

/** deterministic 0..1 noise from a string seed */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (n: number) => {
    const x = Math.sin((h % 9973) * 0.137 + n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
}

/** a rectangle whose edges look hand-torn */
function tornPath(ctx: Ctx, x: number, y: number, w: number, h: number, amp: number, seed: string) {
  const rnd = seeded(seed);
  const step = Math.max(6, amp * 1.6);
  ctx.beginPath();
  let n = 0;
  const jag = () => (rnd(n++) - 0.5) * 2 * amp;
  ctx.moveTo(x + jag(), y + jag());
  for (let px = x; px <= x + w; px += step) ctx.lineTo(px, y + jag());
  for (let py = y; py <= y + h; py += step) ctx.lineTo(x + w + jag(), py);
  for (let px = x + w; px >= x; px -= step) ctx.lineTo(px, y + h + jag());
  for (let py = y + h; py >= y; py -= step) ctx.lineTo(x + jag(), py);
  ctx.closePath();
}

function softShadow(ctx: Ctx, u: number) {
  ctx.shadowColor = "rgba(0,0,0,0.32)";
  ctx.shadowBlur = 22 * u;
  ctx.shadowOffsetY = 9 * u;
}

/** draws a picture or overlay video centred on the origin, in its frame. u = 1 px at 1080 in local units */
function drawFramed(
  ctx: Ctx,
  d: Drawable,
  w: number,
  h: number,
  frame: string,
  u: number,
  seed: string,
  filter: string,
  opts?: { box?: { sx: number; sy: number; sw: number; sh: number }; isVideo?: boolean; flipH?: boolean; flipV?: boolean },
) {
  const m = Math.min(w, h);
  const bx = opts?.box ?? { sx: 0, sy: 0, sw: d.w, sh: d.h };
  const blit = (dx: number, dy: number, dw: number, dh: number) => {
    if (opts?.flipH || opts?.flipV) {
      ctx.save();
      ctx.scale(opts.flipH ? -1 : 1, opts.flipV ? -1 : 1);
      ctx.drawImage(d.src, bx.sx, bx.sy, bx.sw, bx.sh, dx, dy, dw, dh);
      ctx.restore();
    } else {
      ctx.drawImage(d.src, bx.sx, bx.sy, bx.sw, bx.sh, dx, dy, dw, dh);
    }
  };
  switch (frame) {
    case "rounded": {
      const r = Math.min(m * 0.08, 36 * u);
      const border = Math.max(2, 5 * u);
      ctx.save();
      softShadow(ctx, u);
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      roundRect(ctx, -w / 2 - border, -h / 2 - border, w + border * 2, h + border * 2, r + border);
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, -w / 2, -h / 2, w, h, r);
      ctx.clip();
      ctx.filter = filter;
      blit(-w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    case "outline": {
      if (opts?.isVideo) {
        // Live video frame: crisp white rounded border without static per-frame die-cut cache
        const r = Math.min(m * 0.05, 22 * u);
        const border = Math.max(3, 9 * u);
        ctx.save();
        softShadow(ctx, u);
        ctx.fillStyle = "#fff";
        roundRect(ctx, -w / 2 - border, -h / 2 - border, w + border * 2, h + border * 2, r + border);
        ctx.fill();
        ctx.restore();
        ctx.save();
        roundRect(ctx, -w / 2, -h / 2, w, h, r);
        ctx.clip();
        ctx.filter = filter;
        blit(-w / 2, -h / 2, w, h);
        ctx.restore();
        return;
      }
      const cut = dieCut(d, w, h, Math.max(3, 9 * u));
      ctx.save();
      ctx.filter = filter;
      softShadow(ctx, u);
      ctx.drawImage(cut.canvas as CanvasImageSource, -w / 2 - cut.pad, -h / 2 - cut.pad);
      ctx.restore();
      return;
    }
    case "shadow": {
      ctx.save();
      ctx.filter = filter;
      softShadow(ctx, u);
      blit(-w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    case "polaroid": {
      const p = m * 0.06;
      ctx.save();
      softShadow(ctx, u);
      ctx.fillStyle = "#fbfbf8";
      ctx.fillRect(-w / 2 - p, -h / 2 - p, w + p * 2, h + p * 4.2);
      ctx.restore();
      ctx.save();
      ctx.filter = filter;
      blit(-w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    case "circle": {
      const r = m / 2;
      ctx.save();
      softShadow(ctx, u);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(0, 0, r + Math.max(3, 8 * u), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.filter = filter;
      // cover the circle
      const s = (r * 2) / m;
      blit((-w * s) / 2, (-h * s) / 2, w * s, h * s);
      ctx.restore();
      return;
    }
    case "torn": {
      const p = m * 0.05;
      const amp = Math.max(2, m * 0.012);
      ctx.save();
      softShadow(ctx, u);
      ctx.fillStyle = "#f7f4ee";
      tornPath(ctx, -w / 2 - p, -h / 2 - p, w + p * 2, h + p * 2, amp, seed);
      ctx.fill();
      ctx.restore();
      ctx.save();
      tornPath(ctx, -w / 2, -h / 2, w, h, amp * 0.7, seed + "i");
      ctx.clip();
      ctx.filter = filter;
      blit(-w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
  }
  ctx.filter = filter;
  blit(-w / 2, -h / 2, w, h);
  ctx.filter = "none";
}

/* ------------------------------ text ------------------------------ */

let wordSeg: Intl.Segmenter | null = null;
let graphemeSeg: Intl.Segmenter | null = null;
function words(text: string) {
  wordSeg ??= new Intl.Segmenter("th", { granularity: "word" });
  return Array.from(wordSeg.segment(text), (s) => s.segment);
}
function graphemes(text: string) {
  graphemeSeg ??= new Intl.Segmenter("th", { granularity: "grapheme" });
  return Array.from(graphemeSeg.segment(text), (s) => s.segment);
}

/** Thai-aware greedy line wrapping (Thai has no spaces between words). */
export function wrapText(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of words(para)) {
      const candidate = line + w;
      if (line && ctx.measureText(candidate).width > maxW) {
        out.push(line.trimEnd());
        line = w.trimStart();
      } else line = candidate;
    }
    out.push(line.trimEnd());
  }
  return out;
}

interface Run {
  text: string;
  hl: boolean;
}
function runsFor(line: string, highlights: string[] | undefined): Run[] {
  if (!highlights || highlights.length === 0) return [{ text: line, hl: false }];
  const hs = highlights.filter(Boolean).sort((a, b) => b.length - a.length);
  const runs: Run[] = [];
  let i = 0;
  let buf = "";
  while (i < line.length) {
    const h = hs.find((x) => line.startsWith(x, i));
    if (h) {
      if (buf) runs.push({ text: buf, hl: false });
      buf = "";
      runs.push({ text: h, hl: true });
      i += h.length;
    } else {
      buf += line[i];
      i++;
    }
  }
  if (buf) runs.push({ text: buf, hl: false });
  return runs;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawText(ctx: Ctx, c: TextClip, t: number, W: number, H: number, fonts: Record<string, string>, layout?: LayoutBox[]) {
  const st = c.style;
  const tr = transformAt(c, t - c.start);
  const k = Math.min(W, H) / 1080;
  const anim = clipAnimState(c, t, W, H);
  const baseSize = st.size * k;
  const family = fonts[st.font] ?? fonts["noto-sans-thai"] ?? "sans-serif";
  const subScale = st.secondLineScale && st.secondLineScale > 0 && st.secondLineScale < 1 ? st.secondLineScale : 1;
  const thirdScale = st.thirdLineScale && st.thirdLineScale > 0 && st.thirdLineScale < 1 ? st.thirdLineScale : subScale;
  const scaleForPara = (paraIdx: number) => (paraIdx === 0 ? 1 : paraIdx === 1 ? subScale : thirdScale);
  const setLineFont = (lineIdx: number) => {
    const scLine = scaleForPara(lineIdx);
    const sz = baseSize * scLine;
    const wt = lineIdx === 0 || scLine === 1 ? st.weight : Math.max(400, st.weight - 200);
    ctx.font = `${st.italic ? "italic " : ""}${wt} ${sz}px ${family}`;
    return sz;
  };
  ctx.save();
  setLineFont(0);
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D).letterSpacing = `${(st.letterSpacing + anim.extraTracking) * k}px`;
  ctx.textBaseline = "middle";
  const maxW = st.maxWidth * W;
  // wrap each explicit paragraph with its own font scale
  const lines: { text: string; paraIdx: number; size: number; w: number; lh: number }[] = [];
  c.text.split("\n").forEach((para, paraIdx) => {
    const sz = setLineFont(paraIdx);
    const wrapped = wrapText(ctx, para, maxW);
    for (const l of wrapped) {
      lines.push({ text: l, paraIdx, size: sz, w: ctx.measureText(l).width, lh: sz * st.lineHeight });
    }
  });
  const blockW = Math.max(1, ...lines.map((l) => l.w));
  const blockH = lines.reduce((s, l) => s + l.lh, 0);
  const pad = st.background ? st.backgroundPadding * k : 0;
  // a curve only reads on a single short line
  const arcDeg = lines.length === 1 && st.arc && Math.abs(st.arc) >= 3 ? Math.max(-300, Math.min(300, st.arc)) : 0;

  const cx = tr.x * W + anim.dx;
  const cy = tr.y * H + anim.dy;
  const sc = tr.scale * anim.scale;
  ctx.translate(cx, cy);
  ctx.rotate(((tr.rotation + anim.rot) * Math.PI) / 180);
  ctx.scale(sc * anim.scaleX, sc * anim.scaleY);
  ctx.globalAlpha = clamp01(tr.opacity * anim.alpha);
  if (anim.blur > 0.3) ctx.filter = `blur(${(anim.blur * k).toFixed(1)}px)`;
  if (anim.wipe < 1) {
    ctx.beginPath();
    ctx.rect(-blockW / 2 - pad, -blockH / 2 - pad, (blockW + pad * 2) * anim.wipe, blockH + pad * 2);
    ctx.clip();
  } else if (anim.split < 1) {
    ctx.beginPath();
    const sw = (blockW + pad * 2) * anim.split;
    ctx.rect(-sw / 2, -blockH / 2 - pad, sw, blockH + pad * 2);
    ctx.clip();
  }

  // per-unit animation: letters (letter-pop / wave) or words (word-pop)
  const unitMode: "letter" | "word" | "wave" | null = anim.wave < 1 ? "wave" : anim.letterPop < 1 ? "letter" : anim.wordPop < 1 ? "word" : null;
  const unitPop = unitMode === "wave" ? anim.wave : unitMode === "letter" ? anim.letterPop : anim.wordPop;
  const unitsOf = (txt: string) => (unitMode === "word" ? words(txt) : graphemes(txt));
  const allGraphemes = lines.reduce((s, l) => s + graphemes(l.text).length, 0);
  const allUnits = unitMode ? lines.reduce((s, l) => s + unitsOf(l.text).length, 0) : 0;
  // typewriter: how many graphemes are visible
  let budget = Infinity;
  if (anim.reveal < 1) budget = Math.floor(allGraphemes * anim.reveal);

  const drawStyledGlyph = (txt: string, x: number, y: number, hl: boolean, lineScale: number) => {
    if (anim.glitch > 0.05) {
      const off = anim.glitch * 10 * k;
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.globalAlpha *= 0.55;
      ctx.fillStyle = "#00f0ff";
      ctx.fillText(txt, x - off, y);
      ctx.fillStyle = "#ff2a85";
      ctx.fillText(txt, x + off, y);
      ctx.restore();
    }
    if (st.strokeWidth > 0) {
      ctx.save();
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      // the stroke is centred on the outline and the fill covers its inner half: ×2 shows strokeWidth px
      ctx.lineWidth = st.strokeWidth * lineScale * k * 2;
      ctx.strokeStyle = st.strokeColor;
      if (st.shadow) {
        ctx.shadowColor = "rgba(0,0,0,0.48)";
        ctx.shadowBlur = 12 * k;
        ctx.shadowOffsetY = 4 * k;
      }
      ctx.strokeText(txt, x, y);
      ctx.restore();
    }
    if (st.shadow && st.strokeWidth <= 0) {
      ctx.shadowColor = "rgba(0,0,0,0.58)";
      ctx.shadowBlur = 14 * k;
      ctx.shadowOffsetY = 4 * k;
    }
    ctx.fillStyle = hl ? st.highlightColor : st.color;
    ctx.fillText(txt, x, y);
    ctx.shadowColor = "transparent";
  };
  /** spring scale + fade (+ wave vertical bounce) for unit i of n at progress p */
  const unitState = (i: number, n: number, p: number) => {
    const stagger = unitMode === "word" ? 0.55 : unitMode === "wave" ? 0.52 : 0.62;
    const span = 1 - stagger;
    const startP = n > 1 ? (i / (n - 1)) * stagger : 0;
    const lp = clamp01((p - startP) / Math.max(0.08, span));
    if (unitMode === "wave") {
      const hop = Math.sin(lp * Math.PI) * 26 * k;
      const dropIn = (1 - easeOut(lp)) * 18 * k;
      return { lp, scale: 0.72 + 0.28 * easeOut(lp), dy: dropIn - hop, alpha: Math.min(1, lp * 2.8) };
    }
    return { lp, scale: Math.max(0.05, 0.25 + 0.75 * easeOutBack(lp)), dy: 0, alpha: Math.min(1, lp * 2.6) };
  };

  let yCursor = -blockH / 2;
  let globalU = 0;
  for (const line of lines) {
    setLineFont(line.paraIdx);
    const lineScale = scaleForPara(line.paraIdx);
    const lw = line.w;
    const y = yCursor + line.lh / 2;
    yCursor += line.lh;
    let x0 = st.align === "left" ? -blockW / 2 : st.align === "right" ? blockW / 2 - lw : -lw / 2;
    if (st.background && line.text.trim() && !arcDeg) {
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = st.background;
      roundRect(ctx, x0 - pad, y - line.lh / 2 - pad * 0.35, lw + pad * 2, line.lh + pad * 0.7, st.backgroundRadius * k);
      ctx.fill();
      ctx.restore();
    }
    let runs = runsFor(line.text, c.highlights);
    if (budget !== Infinity) {
      const clipped: Run[] = [];
      for (const r of runs) {
        if (budget <= 0) break;
        const g = graphemes(r.text);
        clipped.push({ ...r, text: g.slice(0, budget).join("") });
        budget -= g.length;
      }
      runs = clipped;
    }
    ctx.textAlign = "left";
    if (arcDeg) {
      // text on an arc: each grapheme placed on a circle whose chord is the line width
      const sign = arcDeg > 0 ? 1 : -1;
      const theta = (Math.abs(arcDeg) * Math.PI) / 180;
      const R = lw / theta;
      const sag = R * (1 - Math.cos(theta / 2));
      let d = 0;
      const n = Math.max(1, graphemes(line.text).length);
      let gi = 0;
      for (const r of runs) {
        for (const ch of graphemes(r.text)) {
          const cw = ctx.measureText(ch).width;
          const phi = (d + cw / 2 - lw / 2) / R;
          const st1 = unitMode ? unitState(gi, n, unitPop) : null;
          gi++;
          d += cw;
          if (st1 && st1.lp <= 0.01) continue;
          ctx.save();
          ctx.translate(R * Math.sin(phi), y + sign * (R * (1 - Math.cos(phi)) - sag / 2));
          ctx.rotate(sign * phi);
          if (st1) {
            ctx.globalAlpha *= st1.alpha;
            if (st1.dy) ctx.translate(0, st1.dy);
            ctx.scale(st1.scale, st1.scale);
          }
          drawStyledGlyph(ch, -cw / 2, 0, r.hl, lineScale);
          ctx.restore();
        }
      }
    } else if (unitMode && allUnits > 0) {
      // per-letter / per-word spring pop or wave (CapCut/TikTok signature, safe for Thai tone marks)
      for (const r of runs) {
        for (const u of unitsOf(r.text)) {
          const uw = ctx.measureText(u).width;
          const us = unitState(globalU, allUnits, unitPop);
          globalU++;
          if (us.lp > 0.01) {
            ctx.save();
            ctx.globalAlpha *= us.alpha;
            ctx.translate(x0 + uw / 2, y + us.dy);
            ctx.scale(us.scale, us.scale);
            drawStyledGlyph(u, -uw / 2, 0, r.hl, lineScale);
            ctx.restore();
          }
          x0 += uw;
        }
      }
    } else {
      for (const r of runs) {
        if (!r.text) continue;
        drawStyledGlyph(r.text, x0, y, r.hl, lineScale);
        x0 += ctx.measureText(r.text).width;
      }
    }
  }

  // underline under the last line; it draws itself in as the text arrives
  if (st.underline && !arcDeg && lines.length) {
    const last = lines[lines.length - 1];
    const grow = Math.min(anim.reveal, unitMode ? clamp01(unitPop * 1.15) : 1);
    if (grow > 0.02) {
      const lx = st.align === "left" ? -blockW / 2 : st.align === "right" ? blockW / 2 - last.w : -last.w / 2;
      const ly = blockH / 2 - last.lh * 0.5 + last.size * 0.62;
      const thick = Math.max(1.5 * k, last.size * 0.05);
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = st.color;
      if (st.strokeWidth > 0 && !st.background) {
        ctx.strokeStyle = st.strokeColor;
        ctx.lineWidth = st.strokeWidth * k;
        ctx.strokeRect(lx, ly, last.w * grow, thick);
      }
      ctx.fillRect(lx, ly, last.w * grow, thick);
      ctx.restore();
    }
  }
  ctx.restore();
  const arcH = arcDeg ? (blockW / ((Math.abs(arcDeg) * Math.PI) / 180)) * (1 - Math.cos((Math.abs(arcDeg) * Math.PI) / 360)) : 0;
  layout?.push({ clipId: c.id, cx, cy, w: (blockW + pad * 2) * sc, h: (blockH + pad + arcH) * sc, rotation: tr.rotation });
}

function drawSticker(ctx: Ctx, c: StickerClip, t: number, W: number, H: number, layout?: LayoutBox[]) {
  const k = Math.min(W, H) / 1080;
  const tr = transformAt(c, t - c.start);
  const anim = clipAnimState(c, t, W, H);
  const size = c.size * k;
  const cx = tr.x * W + anim.dx;
  const cy = tr.y * H + anim.dy;
  const sc = tr.scale * anim.scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(((tr.rotation + anim.rot) * Math.PI) / 180);
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp01(tr.opacity * anim.alpha);
  if (anim.blur > 0.3) ctx.filter = `blur(${(anim.blur * k).toFixed(1)}px)`;
  ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(c.emoji, 0, 0);
  ctx.restore();
  layout?.push({ clipId: c.id, cx, cy, w: size * 1.2 * sc, h: size * 1.2 * sc, rotation: tr.rotation });
}

/* ------------------------------ effects ------------------------------ */

function hashNoise(x: number) {
  const s = Math.sin(x * 127.1) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function applyEffect(ctx: Ctx, e: EffectClip, t: number, W: number, H: number, scratch?: AnyCanvas) {
  const p = clamp01((t - e.start) / Math.max(0.01, e.duration));
  const I = e.intensity;
  const k = Math.min(W, H) / 1080;
  const copy = () => {
    if (!scratch) return null;
    const sctx = scratch.getContext("2d") as Ctx;
    sctx.clearRect(0, 0, W, H);
    sctx.drawImage(ctx.canvas as CanvasImageSource, 0, 0);
    return scratch;
  };
  switch (e.effect) {
    case "flash": {
      ctx.save();
      ctx.globalAlpha = I * Math.pow(1 - p, 1.5);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      break;
    }
    case "vignette": {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${0.85 * I})`);
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      break;
    }
    case "shake":
    case "zoom-pulse":
    case "blur":
    case "black-white":
    case "glow": {
      const src = copy();
      if (!src) break;
      ctx.save();
      if (e.effect === "glow") {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.55 * I;
        ctx.filter = `blur(${18 * k}px) brightness(1.1)`;
        ctx.drawImage(src, 0, 0);
        ctx.restore();
        break;
      }
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      if (e.effect === "shake") {
        const amp = 0.025 * W * I;
        ctx.translate(hashNoise(t * 31) * amp, hashNoise(t * 37 + 3) * amp);
        ctx.translate(W / 2, H / 2);
        ctx.scale(1.06, 1.06);
        ctx.translate(-W / 2, -H / 2);
      } else if (e.effect === "zoom-pulse") {
        const z = 1 + 0.15 * I * Math.sin(Math.PI * p);
        ctx.translate(W / 2, H / 2);
        ctx.scale(z, z);
        ctx.translate(-W / 2, -H / 2);
      } else if (e.effect === "blur") ctx.filter = `blur(${24 * I * k}px)`;
      else if (e.effect === "black-white") ctx.filter = `grayscale(${I}) contrast(1.1)`;
      ctx.drawImage(src, 0, 0);
      ctx.restore();
      break;
    }
  }
}

/* ------------------------------ transitions ------------------------------ */

const pictureOf = (c: PictureClip, t: number, o: RenderOptions) => (c.type === "video" ? o.sources.video(c, sourceTimeAt(c, t)) : o.sources.image(c.assetId, c));

/** two full-frame layers: the clip going out and the clip coming in are each drawn whole, then mixed */
const cutLayers: { canvas: Canvasish; g: Ctx }[] = [];
function cutLayer(i: number, W: number, H: number) {
  let l = cutLayers[i];
  if (!l || l.canvas.width !== W || l.canvas.height !== H) {
    const canvas = makeCanvas(W, H);
    l = cutLayers[i] = { canvas, g: canvas.getContext("2d") as Ctx };
  }
  l.g.setTransform(1, 0, 0, 1, 0, 0);
  l.g.globalAlpha = 1;
  l.g.globalCompositeOperation = "source-over";
  l.g.filter = "none";
  l.g.clearRect(0, 0, W, H);
  return l;
}

const blendOf = (c: PictureClip) => (c.blend && c.blend !== "normal" ? (c.blend as GlobalCompositeOperation) : null);

/** a clip inside its transition: it, and the clip going out before it when there is one, drawn as layers and mixed */
function drawCut(ctx: Ctx, project: Project, b: PictureClip, t: number, o: RenderOptions, isMain: boolean) {
  const { width: W, height: H } = o;
  const srcB = pictureOf(b, t, o);
  if (!srcB) return;
  const lb = cutLayer(1, W, H);
  drawMedia(lb.g, project, b, srcB, t, W, H, isMain, o.layout, { plain: true });
  const a = cutInto(project, b.id)?.a;
  const srcA = a ? pictureOf(a, t, o) : null;
  let la: ReturnType<typeof cutLayer> | null = null;
  if (a && srcA) {
    la = cutLayer(0, W, H);
    drawMedia(la.g, project, a, srcA, t, W, H, isMain, undefined, { plain: true, at: clipEnd(a) - 1e-4 });
  }
  const pose = isMain ? null : transformAt(b, t - b.start);
  drawTransition(ctx, b.transition!.type, (t - b.start) / b.transition!.duration, la ? (la.canvas as CanvasImageSource) : null, lb.canvas as CanvasImageSource, W, H, {
    px: pose ? pose.x * W : W / 2,
    py: pose ? pose.y * H : H / 2,
    k: Math.min(W, H) / 1080,
    blendA: a ? blendOf(a) : null,
    blendB: blendOf(b),
  });
}

/* ------------------------------ motion blur ------------------------------ */

/** how many moments of the movement are laid over each other, and the longest stretch of time they cover */
const BLUR_SAMPLES = 6;
export const BLUR_SHUTTER = 0.07;

/** where a clip sits at a moment, in pixels (and degrees), for telling whether it is moving */
function poseOf(c: PictureClip, at: number, W: number, H: number) {
  const tr = transformAt(c, at - c.start);
  const z = zoomAt(c.zoom, at - c.start);
  const a = clipAnimState(c, at, W, H);
  const size = Math.max(W, H) / 2;
  return [tr.x * W + a.dx, tr.y * H + a.dy, tr.scale * a.scale * a.scaleX * size, tr.scale * a.scale * a.scaleY * size, (z?.scale ?? 1) * size, (z?.x ?? 0) * W, (z?.y ?? 0) * H, (tr.rotation + a.rot) * 8];
}

/**
 * A clip drawn with motion blur: while it moves (keyframes, zoom, animations) the picture is drawn at several
 * moments around t and averaged, so the movement smears along its own path. A clip that is not moving costs nothing extra.
 */
function drawMoving(ctx: Ctx, project: Project, c: PictureClip, d: Drawable, t: number, W: number, H: number, isMain: boolean, layout?: LayoutBox[]) {
  const shutter = clamp01(c.motionBlur ?? 0) * BLUR_SHUTTER;
  const from = Math.max(c.start, t - shutter / 2), to = Math.min(clipEnd(c) - 1e-4, t + shutter / 2);
  let moving = false;
  if (shutter > 0 && to > from) {
    const a = poseOf(c, from, W, H), b = poseOf(c, to, W, H);
    moving = a.some((v, i) => Math.abs(v - b[i]) > 0.75);
  }
  if (!moving) return drawMedia(ctx, project, c, d, t, W, H, isMain, layout);
  const sum = cutLayer(3, W, H);
  sum.g.globalCompositeOperation = "lighter";
  sum.g.globalAlpha = 1 / BLUR_SAMPLES;
  for (let i = 0; i < BLUR_SAMPLES; i++) {
    const one = cutLayer(2, W, H);
    drawMedia(one.g, project, c, d, t, W, H, isMain, i === BLUR_SAMPLES >> 1 ? layout : undefined, { plain: true, at: from + ((to - from) * i) / (BLUR_SAMPLES - 1) });
    sum.g.drawImage(one.canvas as CanvasImageSource, 0, 0);
  }
  const blend = blendOf(c);
  ctx.save();
  if (blend) ctx.globalCompositeOperation = blend;
  ctx.drawImage(sum.canvas as CanvasImageSource, 0, 0);
  ctx.restore();
}

/* ------------------------------ frame ------------------------------ */

export function renderFrame(ctx: Ctx, project: Project, t: number, o: RenderOptions) {
  const { width: W, height: H } = o;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = "none";
  ctx.fillStyle = project.background === "blur" ? "#000" : project.background;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const trackIndex = new Map(project.tracks.map((tr, i) => [tr.id, i]));
  const hidden = new Set(project.tracks.filter((tr) => tr.hidden).map((tr) => tr.id));
  const mainId = project.tracks.find((tr) => tr.kind === "video")?.id;
  const active = project.clips
    .filter((c) => !hidden.has(c.trackId) && c.start <= t && t < clipEnd(c) && c.type !== "audio")
    .sort((a, b) => (trackIndex.get(b.trackId) ?? 0) - (trackIndex.get(a.trackId) ?? 0));

  for (const c of active) {
    if (c.type === "video" || c.type === "image") {
      const tr = c.transition;
      if (tr && tr.type !== "none" && tr.duration > 0 && t - c.start < tr.duration) drawCut(ctx, project, c, t, o, c.trackId === mainId);
      else {
        const d = pictureOf(c, t, o);
        if (d) drawMoving(ctx, project, c, d, t, W, H, c.trackId === mainId, o.layout);
      }
    } else if (c.type === "text") drawText(ctx, c, t, W, H, o.fonts, o.layout);
    else if (c.type === "sticker") drawSticker(ctx, c, t, W, H, o.layout);
    else if (c.type === "effect") applyEffect(ctx, c, t, W, H, o.scratch);
  }
}

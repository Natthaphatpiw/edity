/**
 * The compositor. ONE render path for preview and export:
 *   renderFrame(ctx, project, t, sources) draws the frame at timeline time t.
 * Preview feeds it <video> elements; export feeds it frame-accurate decoded canvases.
 */
import type {
  ClipAnimation,
  EffectClip,
  FilterSettings,
  ImageClip,
  Project,
  StickerClip,
  TextClip,
  Transform,
  VideoClip,
  ZoomKey,
} from "./types";
import { clipEnd } from "./types";
import { sourceTimeAt } from "./ops";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export interface Drawable {
  src: CanvasImageSource;
  w: number;
  h: number;
}

export interface FrameSources {
  video: (clip: VideoClip, sourceTime: number) => Drawable | null;
  image: (assetId: string) => Drawable | null;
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

interface AnimState {
  alpha: number;
  dx: number;
  dy: number;
  scale: number;
  reveal: number; // typewriter 0..1
  letterPop: number; // letter-pop progress 0..1 (< 1 while animating in)
  extraTracking: number; // tracking-in extra letter spacing (px at 1080 ref)
  wipe: number; // 0..1 visible fraction from the left
  blur: number;
  flash: number; // white overlay alpha
  dark: number; // black overlay alpha
}

function baseAnim(): AnimState {
  return { alpha: 1, dx: 0, dy: 0, scale: 1, reveal: 1, letterPop: 1, extraTracking: 0, wipe: 1, blur: 0, flash: 0, dark: 0 };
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
  }
}

function clipAnimState(
  c: { start: number; duration: number; animationIn?: ClipAnimation; animationOut?: ClipAnimation },
  t: number,
  W: number,
  H: number,
) {
  const s = baseAnim();
  const lt = t - c.start;
  if (c.animationIn && c.animationIn.duration > 0) applyAnim(s, c.animationIn, lt / c.animationIn.duration, W, H, "in");
  if (c.animationOut && c.animationOut.duration > 0) applyAnim(s, c.animationOut, (c.duration - lt) / c.animationOut.duration, W, H, "out");
  return s;
}

function applyTransition(s: AnimState, c: VideoClip | ImageClip, t: number, W: number, H: number) {
  const tr = c.transition;
  if (!tr || tr.type === "none" || tr.duration <= 0) return;
  const p = (t - c.start) / tr.duration;
  if (p >= 1 || p < 0) return;
  const e = easeInOut(p);
  switch (tr.type) {
    case "fade":
      s.alpha *= e;
      break;
    case "dip-black":
      s.dark = Math.max(s.dark, 1 - e);
      break;
    case "flash":
      s.flash = Math.max(s.flash, Math.pow(1 - p, 2));
      break;
    case "zoom":
      s.scale *= 1 + 0.35 * (1 - easeOut(p));
      s.blur += (1 - p) * 14;
      break;
    case "slide-left":
      s.dx += (1 - easeOut(p)) * W;
      break;
    case "slide-up":
      s.dy += (1 - easeOut(p)) * H;
      break;
    case "whip":
      s.dx += (1 - easeOut(p)) * W * 0.5;
      s.blur += (1 - p) * 26;
      break;
    case "blur":
      s.blur += (1 - p) * 30;
      break;
  }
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
  }
  const blur = ((f?.blur ?? 0) + extraBlur) * k;
  if (blur > 0.3) parts.push(`blur(${blur.toFixed(1)}px)`);
  return parts.length ? parts.join(" ") : "none";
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

function drawMedia(
  ctx: Ctx,
  project: Project,
  c: VideoClip | ImageClip,
  d: Drawable,
  t: number,
  W: number,
  H: number,
  isMain: boolean,
  layout?: LayoutBox[],
) {
  const k = Math.min(W, H) / 1080;
  const anim = clipAnimState(c, t, W, H);
  applyTransition(anim, c, t, W, H);
  const tr: Transform = c.transform;
  const { w, h } = fitRect(d.w, d.h, W, H, c.fit);
  const z = zoomAt(c.zoom, t - c.start);

  // blurred background fill for letterboxed main footage
  if (isMain && c.fit === "contain" && project.background === "blur") {
    const cover = fitRect(d.w, d.h, W, H, "cover");
    ctx.save();
    ctx.filter = `blur(${30 * k}px) brightness(0.75)`;
    ctx.drawImage(d.src, (W - cover.w) / 2 - 20, (H - cover.h) / 2 - 20, cover.w + 40, cover.h + 40);
    ctx.restore();
  }

  ctx.save();
  if (z && z.scale !== 1) {
    ctx.translate(z.x * W, z.y * H);
    ctx.scale(z.scale, z.scale);
    ctx.translate(-z.x * W, -z.y * H);
  }
  const cx = tr.x * W + anim.dx;
  const cy = tr.y * H + anim.dy;
  ctx.translate(cx, cy);
  ctx.rotate((tr.rotation * Math.PI) / 180);
  const sc = tr.scale * anim.scale;
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp01(tr.opacity * anim.alpha);
  if (anim.wipe < 1) {
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w * anim.wipe, h);
    ctx.clip();
  }
  ctx.filter = filterString(c.filter, anim.blur, k);
  ctx.drawImage(d.src, -w / 2, -h / 2, w, h);
  ctx.filter = "none";
  drawTone(ctx, c.filter, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (anim.flash > 0) {
    ctx.save();
    ctx.globalAlpha = anim.flash;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (anim.dark > 0) {
    ctx.save();
    ctx.globalAlpha = anim.dark;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  layout?.push({ clipId: c.id, cx, cy, w: Math.min(w * sc, W * 4), h: Math.min(h * sc, H * 4), rotation: tr.rotation });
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
  const k = Math.min(W, H) / 1080;
  const anim = clipAnimState(c, t, W, H);
  const baseSize = st.size * k;
  const family = fonts[st.font] ?? fonts["noto-sans-thai"] ?? "sans-serif";
  const subScale = st.secondLineScale && st.secondLineScale > 0 && st.secondLineScale < 1 ? st.secondLineScale : 1;
  const setLineFont = (lineIdx: number) => {
    const sz = lineIdx === 0 ? baseSize : baseSize * subScale;
    const wt = lineIdx === 0 || subScale === 1 ? st.weight : Math.max(400, st.weight - 200);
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

  const cx = c.transform.x * W + anim.dx;
  const cy = c.transform.y * H + anim.dy;
  const sc = c.transform.scale * anim.scale;
  ctx.translate(cx, cy);
  ctx.rotate((c.transform.rotation * Math.PI) / 180);
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp01(c.transform.opacity * anim.alpha);
  if (anim.wipe < 1) {
    ctx.beginPath();
    ctx.rect(-blockW / 2 - pad, -blockH / 2 - pad, (blockW + pad * 2) * anim.wipe, blockH + pad * 2);
    ctx.clip();
  }

  const allGraphemes = lines.reduce((s, l) => s + graphemes(l.text).length, 0);
  // typewriter: how many graphemes are visible
  let budget = Infinity;
  if (anim.reveal < 1) budget = Math.floor(allGraphemes * anim.reveal);

  const drawStyledGlyph = (txt: string, x: number, y: number, hl: boolean, lineScale: number) => {
    if (st.strokeWidth > 0) {
      ctx.save();
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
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

  let yCursor = -blockH / 2;
  let globalG = 0;
  for (const line of lines) {
    setLineFont(line.paraIdx);
    const lineScale = line.paraIdx === 0 ? 1 : subScale;
    const lw = line.w;
    const y = yCursor + line.lh / 2;
    yCursor += line.lh;
    let x0 = st.align === "left" ? -blockW / 2 : st.align === "right" ? blockW / 2 - lw : -lw / 2;
    if (st.background && line.text.trim()) {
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
    if (anim.letterPop < 1 && allGraphemes > 0) {
      // per-grapheme spring pop (CapCut/TikTok signature, safe for Thai tone marks)
      const totalG = Math.max(1, allGraphemes);
      const stagger = 0.62;
      const span = 1 - stagger;
      for (const r of runs) {
        for (const ch of graphemes(r.text)) {
          const cw = ctx.measureText(ch).width;
          const startP = totalG > 1 ? (globalG / (totalG - 1)) * stagger : 0;
          const lp = clamp01((anim.letterPop - startP) / Math.max(0.08, span));
          globalG++;
          if (lp > 0.01) {
            const gScale = Math.max(0.05, 0.25 + 0.75 * easeOutBack(lp));
            ctx.save();
            ctx.globalAlpha *= Math.min(1, lp * 2.6);
            ctx.translate(x0 + cw / 2, y);
            ctx.scale(gScale, gScale);
            drawStyledGlyph(ch, -cw / 2, 0, r.hl, lineScale);
            ctx.restore();
          }
          x0 += cw;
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
  ctx.restore();
  layout?.push({ clipId: c.id, cx, cy, w: (blockW + pad * 2) * sc, h: (blockH + pad) * sc, rotation: c.transform.rotation });
}

function drawSticker(ctx: Ctx, c: StickerClip, t: number, W: number, H: number, layout?: LayoutBox[]) {
  const k = Math.min(W, H) / 1080;
  const anim = clipAnimState(c, t, W, H);
  const size = c.size * k;
  const cx = c.transform.x * W + anim.dx;
  const cy = c.transform.y * H + anim.dy;
  const sc = c.transform.scale * anim.scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((c.transform.rotation * Math.PI) / 180);
  ctx.scale(sc, sc);
  ctx.globalAlpha = clamp01(c.transform.opacity * anim.alpha);
  ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(c.emoji, 0, 0);
  ctx.restore();
  layout?.push({ clipId: c.id, cx, cy, w: size * 1.2 * sc, h: size * 1.2 * sc, rotation: c.transform.rotation });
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
    if (c.type === "video") {
      const d = o.sources.video(c, sourceTimeAt(c, t));
      if (d) drawMedia(ctx, project, c, d, t, W, H, c.trackId === mainId, o.layout);
    } else if (c.type === "image") {
      const d = o.sources.image(c.assetId);
      if (d) drawMedia(ctx, project, c, d, t, W, H, c.trackId === mainId, o.layout);
    } else if (c.type === "text") drawText(ctx, c, t, W, H, o.fonts, o.layout);
    else if (c.type === "sticker") drawSticker(ctx, c, t, W, H, o.layout);
    else if (c.type === "effect") applyEffect(ctx, c, t, W, H, o.scratch);
  }
}

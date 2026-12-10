/**
 * Deterministic half of the AI system:
 *   validateScript()  — checks/normalizes an EditScript, returns errors for the LLM3 repair loop
 *   compileScript()   — applies it to the project through the same ops the UI uses
 * LLMs decide WHAT to do; this code guarantees it is executable and maps source
 * times onto the final timeline.
 */
import { IMAGE_FRAMES, LOOP_MOTIONS, type EditScript, type PlanOp, type PlanSegment, type TimedText, type VideoUnderstanding } from "./contracts";
import type { AnimationType, AspectRatio, AudioClip, Clip, ClipAnimation, EffectKind, ImageFrame, LoopMotion, LoopMotionType, Project, TextClip, TransitionType, VideoClip } from "../editor/types";
import { ASPECT_SIZES } from "../editor/types";
import { addAsset, addClip, makeAudioClip, makeVideoClip, mainTrack, pruneTracks, uid } from "../editor/ops";
import { ANIMATION_LABELS, DEFAULT_FILTER, DEFAULT_TRANSFORM, EFFECT_LABELS, FILTER_PRESETS, MOTION_DEFAULTS, TEXT_PRESETS, TRANSITION_LABELS } from "../editor/presets";
import { roleOfPreset, type StyleDNA } from "./reference";
import { FONT_META } from "../editor/font-meta";
import { findLibraryItem, resolveSfxId } from "../library/catalog";
import { libraryAssetFromItem } from "./library-asset";
import { POSITIONS, SAFE_ZONE } from "./catalog";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const isMotion = (v: unknown): v is LoopMotionType => typeof v === "string" && (LOOP_MOTIONS as readonly string[]).includes(v) && v !== "none";
const motionOf = (type: LoopMotionType, amount?: number): LoopMotion => ({ type, ...MOTION_DEFAULTS[type], ...(isNum(amount) ? { amount } : {}) });

export interface ValidationResult {
  script: EditScript;
  errors: string[];
  warnings: string[];
}

export function validateScript(input: EditScript, project: Project): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const s: EditScript = JSON.parse(JSON.stringify(input ?? {}));
  s.version = 1;
  if (!s.aspectRatio || !ASPECT_SIZES[s.aspectRatio as AspectRatio]) s.aspectRatio = project.aspectRatio;
  if (!FILTER_PRESETS[s.filterPreset]) {
    if (s.filterPreset) warnings.push(`ไม่รู้จักฟิลเตอร์ "${s.filterPreset}" ใช้ "none" แทน`);
    s.filterPreset = "none";
  }
  s.sourceVolume = isNum(s.sourceVolume) ? clamp(s.sourceVolume, 0, 2) : 1;

  const segs: PlanSegment[] = [];
  (s.segments ?? []).forEach((g, i) => {
    const a = assets.get(g.assetId);
    if (!a || a.kind !== "video") {
      errors.push(`segments[${i}]: assetId "${g.assetId}" ไม่ใช่วิดีโอในโปรเจกต์`);
      return;
    }
    if (!isNum(g.from) || !isNum(g.to)) {
      errors.push(`segments[${i}]: from/to ต้องเป็นตัวเลข`);
      return;
    }
    const from = clamp(g.from, 0, a.duration);
    const to = clamp(g.to, 0, a.duration);
    if (to - from < 0.15) {
      errors.push(`segments[${i}]: ช่วง ${g.from}–${g.to} สั้นเกินไปหรือกลับด้าน (ไฟล์ยาว ${a.duration.toFixed(2)}s)`);
      return;
    }
    if (g.to > a.duration + 0.5) warnings.push(`segments[${i}] เกินความยาวไฟล์ ปรับเป็น ${to.toFixed(2)}s`);
    let transition = g.transition || "none";
    if (!TRANSITION_LABELS[transition]) {
      warnings.push(`ไม่รู้จักทรานสิชัน "${transition}"`);
      transition = "none";
    }
    segs.push({ ...g, from, to, speed: isNum(g.speed) ? clamp(g.speed, 0.5, 3) : 1, transition, why: g.why ?? "" });
  });
  if (segs.length === 0) errors.push("ต้องมี segments อย่างน้อย 1 ช่วง");
  s.segments = segs;

  const ops: PlanOp[] = [];
  (s.ops ?? []).forEach((op, i) => {
    const where = `ops[${i}] (${op.tool})`;
    if (!["text", "captions", "sfx", "music", "zoom", "sticker", "effect", "image"].includes(op.tool)) {
      errors.push(`${where}: ไม่รู้จักเครื่องมือ`);
      return;
    }
    if (!["source", "timeline", "end"].includes(op.timeRef)) op.timeRef = "timeline";
    if (op.timeRef === "source" && !assets.has(op.assetId)) {
      errors.push(`${where}: timeRef=source แต่ assetId "${op.assetId}" ไม่มีในโปรเจกต์`);
      return;
    }
    if (!isNum(op.start)) {
      errors.push(`${where}: start ต้องเป็นตัวเลข`);
      return;
    }
    if (!isNum(op.end)) op.end = op.start + 2;
    if (op.timeRef !== "end" && op.end < op.start) [op.start, op.end] = [op.end, op.start];
    if ((op.tool === "sfx" || op.tool === "music") && !findLibraryItem(op.soundId ?? "")) {
      errors.push(`${where}: ไม่มีเสียง "${op.soundId}" ในคลัง`);
      return;
    }
    if (op.tool === "sfx" && findLibraryItem(op.soundId!)?.kind !== "sfx") {
      errors.push(`${where}: "${op.soundId}" ไม่ใช่ SFX`);
      return;
    }
    if (op.tool === "music" && findLibraryItem(op.soundId!)?.kind !== "music") {
      errors.push(`${where}: "${op.soundId}" ไม่ใช่เพลง`);
      return;
    }
    if (op.tool === "text" && !op.text?.trim()) {
      errors.push(`${where}: ไม่มีข้อความ`);
      return;
    }
    if ((op.tool === "text" || op.tool === "captions") && op.preset && !TEXT_PRESETS[op.preset]) {
      warnings.push(`${where}: ไม่รู้จักพรีเซ็ต "${op.preset}" ใช้ค่าเริ่มต้นแทน`);
      op.preset = undefined;
    }
    if (op.font && !(op.font in FONT_META)) op.font = undefined;
    if (op.animationIn && !ANIMATION_LABELS[op.animationIn]) op.animationIn = undefined;
    if (op.animationOut && !ANIMATION_LABELS[op.animationOut]) op.animationOut = undefined;
    if (op.tool === "effect" && !EFFECT_LABELS[op.effect ?? ""]) {
      errors.push(`${where}: ไม่รู้จักเอฟเฟกต์ "${op.effect}"`);
      return;
    }
    if (op.tool === "sticker" && !op.emoji) {
      errors.push(`${where}: ไม่มี emoji`);
      return;
    }
    if (op.tool === "image" && !op.imageQuery?.trim() && !op.imagePrompt?.trim() && !op.imageAssetId) {
      errors.push(`${where}: ภาพประกอบต้องมี imageQuery หรือ imagePrompt`);
      return;
    }
    if (op.motion && !(LOOP_MOTIONS as readonly string[]).includes(op.motion)) op.motion = undefined;
    if (op.frame && !(IMAGE_FRAMES as readonly string[]).includes(op.frame)) op.frame = undefined;
    ops.push(op);
  });
  s.ops = ops;
  return { script: s, errors, warnings };
}

/* ------------------------------------------------------------------ */

export interface MapEntry {
  assetId: string;
  from: number;
  to: number;
  tlStart: number;
  speed: number;
  clipId: string;
}

function mapper(entries: MapEntry[]) {
  /** all timeline times where source time s of asset appears */
  const all = (assetId: string, s: number) =>
    entries.filter((e) => e.assetId === assetId && s >= e.from - 1e-6 && s < e.to).map((e) => e.tlStart + (s - e.from) / e.speed);

  /** maps a source range to timeline ranges (one per occurrence), clipping cut parts */
  const range = (assetId: string, s: number, e: number) => {
    const out: { start: number; end: number }[] = [];
    for (const m of entries) {
      if (m.assetId !== assetId) continue;
      const a = Math.max(s, m.from),
        b = Math.min(e, m.to);
      if (b - a > 0.05) out.push({ start: m.tlStart + (a - m.from) / m.speed, end: m.tlStart + (b - m.from) / m.speed });
    }
    // merge adjacent pieces (a sentence split by a small cut stays one caption)
    out.sort((x, y) => x.start - y.start);
    const merged: { start: number; end: number }[] = [];
    for (const r of out) {
      const last = merged[merged.length - 1];
      if (last && r.start - last.end < 0.05) last.end = Math.max(last.end, r.end);
      else merged.push({ ...r });
    }
    return merged;
  };
  return { all, range };
}

let seg: Intl.Segmenter | null = null;
/** Splits a Thai sentence into balanced caption chunks of <= maxChars, on word boundaries without tiny orphan tails. */
export function chunkCaption(text: string, maxChars: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];
  seg ??= new Intl.Segmenter("th", { granularity: "word" });
  const words = Array.from(seg.segment(clean), (x) => x.segment);
  const groups: string[][] = [];
  let cur: string[] = [];
  let curLen = 0;
  for (const w of words) {
    if (cur.length && curLen + w.length > maxChars) {
      groups.push(cur);
      cur = [w.trimStart()];
      curLen = cur[0].length;
    } else {
      cur.push(w);
      curLen += w.length;
    }
  }
  if (cur.length) groups.push(cur);
  // Prevent tiny 1–4 char orphan tail chunks (e.g. "รัก" split off from "น่ารัก")
  if (groups.length >= 2) {
    const last = groups[groups.length - 1];
    const prev = groups[groups.length - 2];
    const lastStr = last.join("").trim();
    if (lastStr.length <= 4) {
      const merged = [...prev, ...last];
      if (merged.join("").trim().length <= maxChars + 3) {
        groups.splice(groups.length - 2, 2, merged);
      } else {
        const half = Math.ceil(merged.join("").trim().length / 2);
        const a: string[] = [];
        let len = 0;
        let idx = 0;
        while (idx < merged.length && (a.length === 0 || len + merged[idx].length <= half + 2)) {
          a.push(merged[idx]);
          len += merged[idx].length;
          idx++;
        }
        const b = merged.slice(idx);
        if (a.join("").trim() && b.join("").trim().length > lastStr.length) {
          groups.splice(groups.length - 2, 2, a, b);
        }
      }
    }
  }
  return groups.map((g) => g.join("").trim()).filter(Boolean);
}

function placeY(op: PlanOp, fallback: number) {
  if (op.position === "custom" && isNum(op.y)) return clamp(op.y / 100, SAFE_ZONE.yMin, SAFE_ZONE.yMax);
  if (op.position && op.position !== "custom") return POSITIONS[op.position];
  return fallback;
}
function placeX(op: PlanOp) {
  return op.position === "custom" && isNum(op.x) ? clamp(op.x / 100, SAFE_ZONE.xMin, SAFE_ZONE.xMax) : 0.5;
}

export interface CompileStats {
  originalDuration: number;
  finalDuration: number;
  segments: number;
  captions: number;
  texts: number;
  sfx: number;
  music: number;
  zooms: number;
  stickers: number;
  effects: number;
  images?: number;
}

/** Gently snaps segment edges to nearby signal-detected silence boundaries so speech isn't clipped mid-syllable. */
function snapSegmentsToSilences(segments: PlanSegment[], understanding: VideoUnderstanding | null): PlanSegment[] {
  if (!understanding?.length) return segments;
  const silByAsset = new Map(understanding.map((u) => [u.assetId, u.signalSilences ?? []]));
  const PAD = 0.05;
  const TOL = 0.22;
  return segments.map((g) => {
    const sils = silByAsset.get(g.assetId);
    if (!sils?.length) return g;
    let { from, to } = g;
    // if `from` sits near the end of a silence (start of speech), snap inside the silence tail
    for (const s of sils) {
      if (Math.abs(from - s.end) <= TOL && from > s.start) {
        from = Math.max(s.start, s.end - PAD);
        break;
      }
    }
    // if `to` sits near the start of a silence (end of speech), snap inside the silence head
    for (const s of sils) {
      if (Math.abs(to - s.start) <= TOL && to < s.end) {
        to = Math.min(s.end, s.start + PAD);
        break;
      }
    }
    return to - from >= 0.2 ? { ...g, from, to } : g;
  });
}

export function compileScript(
  base: Project,
  script: EditScript,
  understanding: VideoUnderstanding | null,
  style?: StyleDNA | null,
): { project: Project; stats: CompileStats; warnings: string[] } {
  const warnings: string[] = [];
  let p: Project = { ...base, aspectRatio: script.aspectRatio };
  const main = mainTrack(p);
  const usedAssets = new Set(script.segments.map((g) => g.assetId));
  const originalDuration = [...usedAssets].reduce((s, id) => s + (p.assets.find((a) => a.id === id)?.duration ?? 0), 0);

  // remove previous AI output + current main track (AI rebuilds the cut)
  p = { ...p, clips: p.clips.filter((c) => !c.aiNote && c.trackId !== main.id) };

  // ---- main track ----
  const filter = { ...DEFAULT_FILTER, preset: script.filterPreset, ...(FILTER_PRESETS[script.filterPreset]?.values ?? {}) };
  const entries: MapEntry[] = [];
  let t = 0;
  const mainClips: VideoClip[] = [];
  const snappedSegs = snapSegmentsToSilences(script.segments, understanding);
  for (const g of snappedSegs) {
    const asset = p.assets.find((a) => a.id === g.assetId)!;
    const c = makeVideoClip(asset, t, g.from, g.to) as VideoClip;
    c.trackId = main.id;
    c.speed = g.speed;
    c.duration = (g.to - g.from) / g.speed;
    c.volume = script.sourceVolume;
    c.filter = { ...filter };
    c.aiNote = g.why || "ช่วงที่ AI เลือกเก็บไว้";
    if (g.transition !== "none") c.transition = { type: g.transition as TransitionType, duration: g.transition === "flash" ? 0.25 : 0.35 };
    entries.push({ assetId: g.assetId, from: g.from, to: g.to, tlStart: t, speed: g.speed, clipId: c.id });
    mainClips.push(c);
    t += c.duration;
  }
  const total = t;
  p = { ...p, clips: [...p.clips, ...mainClips] };
  const stats: CompileStats = {
    originalDuration,
    finalDuration: total,
    segments: mainClips.length,
    captions: 0,
    texts: 0,
    sfx: 0,
    music: 0,
    zooms: 0,
    stickers: 0,
    effects: 0,
    images: 0,
  };
  p = applyOps(p, script.ops, { entries, total, mainId: main.id, understanding, defaultAssetId: script.segments[0]?.assetId ?? "", style }, stats, warnings);
  return { project: pruneTracks(p), stats, warnings };
}


export interface OpContext {
  entries: MapEntry[];
  total: number;
  mainId: string;
  understanding: VideoUnderstanding | null;
  defaultAssetId: string;
  /** the reference clip's style: fills in what an op leaves open (house style) */
  style?: StyleDNA | null;
}

/** Adds tool ops (text/captions/sfx/music/zoom/sticker/effect) to a project whose main track is described by ctx.entries. */
export function applyOps(project: Project, ops: PlanOp[], ctx: OpContext, stats: CompileStats, warnings: string[]): Project {
  let p = project;
  const { entries, total, understanding } = ctx;
  const main = { id: ctx.mainId };
  const map = mapper(entries);

  const timeRange = (op: PlanOp): { start: number; end: number }[] => {
    if (op.timeRef === "timeline") {
      const s = clamp(op.start, 0, total),
        e = clamp(op.end, 0, total);
      return e - s > 0.05 ? [{ start: s, end: e }] : [];
    }
    if (op.timeRef === "end") {
      const s = clamp(total - op.start, 0, total),
        e = clamp(total - op.end, 0, total);
      return e - s > 0.05 ? [{ start: s, end: e }] : [];
    }
    return map.range(op.assetId, op.start, Math.max(op.end, op.start + 0.1));
  };
  /** last (main-flow) occurrence for one-off overlays */
  const primary = (op: PlanOp) => {
    const r = timeRange(op);
    if (r.length === 0 && op.timeRef === "source") {
      // anchor was cut — snap to the nearest kept moment
      const occ = map.all(op.assetId, op.start);
      if (occ.length) return { start: occ[occ.length - 1], end: occ[occ.length - 1] + Math.max(0.5, op.end - op.start) };
      const after = entries.filter((e) => e.assetId === op.assetId && e.from >= op.start).sort((a, b) => a.from - b.from)[0];
      if (after) return { start: after.tlStart, end: after.tlStart + Math.max(0.5, op.end - op.start) };
      return null;
    }
    return r[r.length - 1] ?? null;
  };


  const hasCaptions = ops.some((o) => o.tool === "captions");
  type Box = { clipId?: string; start: number; end: number; x: number; y: number; preset?: string; fixed?: boolean; fullWidth?: boolean; region?: "top" | "middle" | "bottom" };
  const placed: Box[] = [];
  // seed occupied boxes from any text already burned into the source footage
  for (const u of understanding ?? []) {
    for (const ex of u.existingText ?? []) {
      const y = ex.region === "top" ? POSITIONS.top : ex.region === "bottom" ? POSITIONS.bottom : POSITIONS.center;
      for (const r of map.range(u.assetId, ex.start, ex.end)) placed.push({ start: r.start, end: r.end, x: 0.5, y, fixed: true, fullWidth: true, region: ex.region });
    }
  }

  const overlapsTime = (aS: number, aE: number, bS: number, bE: number) => aS < bE - 0.04 && aE > bS + 0.04;

  const resolvePlacement = (start: number, end: number, wantedX: number, wantedY: number, presetId: string): { y: number; start: number; end: number } => {
    // 1) Never extend an overlay past an upcoming burned-in text box in the same vertical band
    let clampedEnd = end;
    for (const b of placed) {
      if (b.fixed && Math.abs(b.y - wantedY) < 0.115 && b.start > start + 0.3 && b.start < clampedEnd) {
        clampedEnd = Math.max(start + 0.35, b.start - 0.04);
      }
    }
    const isShortPop = presetId === "keyword-pop" || presetId === "verdict-yes" || presetId === "verdict-no";
    // 2) If a sequential kinetic keyword overlaps the tail of a previous kinetic keyword in the same region, trim the previous one cleanly
    if (isShortPop) {
      for (const b of placed) {
        if (!b.fixed && b.clipId && b.preset === presetId && overlapsTime(start, clampedEnd, b.start, b.end) && Math.abs(b.x - wantedX) < 0.34 && start > b.start + 0.25) {
          const cutTo = Math.max(b.start + 0.25, start - 0.03);
          b.end = cutTo;
          p = { ...p, clips: p.clips.map((c) => (c.id === b.clipId ? { ...c, duration: Math.max(0.2, cutTo - c.start) } : c)) };
        }
      }
    }
    // 3) True 2D collision check (left/right split badges at x=28 & x=70 don't collide with each other)
    const hits = (y: number) =>
      placed.some(
        (b) =>
          overlapsTime(start, clampedEnd, b.start, b.end) &&
          Math.abs(b.y - y) < 0.115 &&
          (b.fullWidth || Math.abs(b.x - wantedX) < 0.34),
      );
    if (!hits(wantedY)) return { y: wantedY, start, end: clampedEnd };
    const candidates = hasCaptions ? [POSITIONS.top, POSITIONS.upper, 0.21, 0.33, 0.57] : [POSITIONS.top, POSITIONS.upper, 0.21, 0.62, POSITIONS.lower];
    for (const cy of candidates) if (!hits(cy)) return { y: cy, start, end: clampedEnd };
    return { y: wantedY, start, end: clampedEnd };
  };

  const defaultMotion = (presetId: string): LoopMotionType | null =>
    presetId === "keyword-pop" ? "float" : presetId === "badge-note" ? "sway" : presetId.startsWith("verdict") ? "pulse" : presetId === "cta-basket" ? "pulse" : null;
  const defaultAnimIn = (presetId: string, role: TextClip["role"]): ClipAnimation | undefined => {
    if (presetId === "product-luxury") return { type: "tracking-in", duration: 0.45 };
    if (presetId === "keyword-pop") return { type: "letter-pop", duration: 0.36 };
    if (presetId === "caption-punchy") return { type: "pop", duration: 0.14 };
    if (role === "caption") return undefined;
    return { type: "pop", duration: 0.28 };
  };

  /** how many times each role has been placed (to alternate tilt like the reference) */
  const roleCount = new Map<string, number>();
  const textClip = (op: PlanOp, text: string, start: number, end: number, defPreset: string, defY: number, highlights?: string[]): Omit<TextClip, "trackId"> => {
    const presetId = op.preset && TEXT_PRESETS[op.preset] ? op.preset : defPreset;
    const preset = TEXT_PRESETS[presetId];
    const style = { ...preset.style };
    // the reference clip's look for this kind of text, where the plan left it open
    const roleId = roleOfPreset(presetId);
    const rs = ctx.style?.textRoles?.find((r) => r.role === roleId);
    const nth = roleCount.get(roleId) ?? 0;
    roleCount.set(roleId, nth + 1);
    if (rs) {
      if (rs.font in FONT_META) style.font = rs.font;
      if (isHex(rs.color)) style.color = rs.color;
      if (isHex(rs.highlightColor)) style.highlightColor = rs.highlightColor;
      if (isHex(rs.strokeColor)) style.strokeColor = rs.strokeColor;
      else if (rs.strokeColor === "none") style.strokeWidth = 0;
      if (rs.background === "none") style.background = null;
      else if (isHex(rs.background)) style.background = rs.background;
      style.size = Math.round(style.size * ({ s: 0.8, m: 1, l: 1.2, xl: 1.45 }[rs.size] ?? 1));
      if (rs.letterSpacing === "wide") style.letterSpacing = Math.max(style.letterSpacing, 8);
      if (rs.letterSpacing === "tight") style.letterSpacing = Math.min(style.letterSpacing, 0);
      if (rs.underline) style.underline = true;
      if (isNum(rs.arc) && Math.abs(rs.arc) >= 3) style.arc = clamp(rs.arc, -120, 120);
    }
    if (op.font && op.font in FONT_META) style.font = op.font;
    if (isNum(op.size)) style.size = clamp(op.size, 20, 220);
    if (op.color) style.color = op.color;
    if (op.background) style.background = op.background === "none" ? null : op.background;
    if (typeof op.underline === "boolean") style.underline = op.underline;
    if (isNum(op.arc)) style.arc = Math.abs(op.arc) >= 3 ? clamp(op.arc, -120, 120) : undefined;
    const animIn = op.animationIn ?? (rs && rs.animationIn !== "none" && ANIMATION_LABELS[rs.animationIn] ? rs.animationIn : undefined);
    const animOut = op.animationOut ?? (rs && rs.animationOut !== "none" && ANIMATION_LABELS[rs.animationOut] ? rs.animationOut : undefined);
    const animInDur =
      animIn === "tracking-in" ? 0.45 : animIn === "letter-pop" || animIn === "word-pop" ? 0.38 : animIn === "typewriter" ? clamp(text.length * 0.045, 0.35, 1.1) : animIn === "swing" || animIn === "drop" ? 0.6 : presetId === "caption-punchy" ? 0.14 : 0.28;
    const refTilt = rs && rs.rotation ? clamp(Math.abs(rs.rotation), 0, 20) * (rs.rotationVaries && nth % 2 ? -1 : 1) : 0;
    const rot = isNum(op.rotation) ? clamp(op.rotation, -25, 25) : refTilt;
    // never dead still: kinetic words breathe a little unless the reference shows them still
    const motionType = isMotion(op.motion) ? op.motion : rs ? (isMotion(rs.motion) ? rs.motion : null) : defaultMotion(presetId);
    return {
      id: uid("clp"),
      type: "text",
      role: preset.role,
      name: text.slice(0, 24),
      text,
      start,
      duration: Math.max(0.2, end - start),
      style,
      highlights,
      transform: { ...DEFAULT_TRANSFORM, x: placeX(op), y: placeY(op, defY), rotation: rot },
      animationIn: animIn ? { type: animIn as AnimationType, duration: animInDur } : defaultAnimIn(presetId, preset.role),
      animationOut: animOut ? { type: animOut as AnimationType, duration: 0.2 } : preset.role === "caption" ? undefined : { type: "fade", duration: 0.16 },
      motion: motionType ? motionOf(motionType, presetId === "keyword-pop" && !isMotion(op.motion) ? 0.22 : undefined) : undefined,
      aiNote: op.why || "ข้อความจาก AI",
    };
  };

  const placedSfxTimes: number[] = [];
  const BRIDGE_SFX = new Set(["whoosh-snap", "swoosh-fast", "swoosh-smooth", "zoom-whoosh"]);

  for (const op of ops) {
    switch (op.tool) {
      case "text": {
        const r = primary(op);
        if (!r) {
          warnings.push(`ข้าม “${op.text}” เพราะช่วงเวลาถูกตัดออก`);
          break;
        }
        const presetId = op.preset && TEXT_PRESETS[op.preset] ? op.preset : "title-tiktok";
        const chars = (op.text ?? "").replace(/\s+/g, "").length;
        const isKinetic = presetId === "keyword-pop" || presetId === "verdict-yes" || presetId === "verdict-no";
        const rawDur = r.end - r.start;
        // Respect LLM's explicit timing when already reasonable; only enforce a readable minimum when too short
        const floorDur = isKinetic ? clamp(0.48 + chars * 0.035, 0.55, 1.1) : clamp(0.95 + chars * 0.035, 1.0, 2.2);
        const end = Math.min(total, rawDur >= floorDur ? r.end : r.start + floorDur);
        const defY = presetId.startsWith("cta") ? POSITIONS.bottom : presetId === "price-tag" ? 0.58 : presetId === "badge-note" ? POSITIONS.upper : POSITIONS.top;
        const wantedX = placeX(op);
        const wantedY = placeY(op, defY);
        const resolved = resolvePlacement(r.start, end, wantedX, wantedY, presetId);
        const clip = textClip(op, op.text!, resolved.start, resolved.end, "title-tiktok", resolved.y, op.highlights);
        clip.transform.y = resolved.y;
        p = addClip(p, clip);
        placed.push({ clipId: clip.id, start: clip.start, end: clip.start + clip.duration, x: clip.transform.x, y: clip.transform.y, preset: presetId });
        stats.texts++;
        break;
      }
      case "captions": {
        const maxChars = clamp(op.maxCharsPerLine ?? 14, 8, 40);
        const lines: (TimedText & { assetId: string })[] = op.captionLines?.length
          ? op.captionLines.map((l) => ({ ...l, assetId: op.assetId || ctx.defaultAssetId }))
          : (understanding ?? []).flatMap((u) => u.transcript.map((l) => ({ ...l, assetId: u.assetId })));
        if (!lines.length) {
          warnings.push("ไม่มี transcript สำหรับทำซับ");
          break;
        }
        const caps: { start: number; end: number; text: string }[] = [];
        for (const line of lines) {
          const pieces = chunkCaption(line.text, maxChars);
          const totalChars = pieces.reduce((s, x) => s + x.length, 0) || 1;
          let cursor = line.start;
          for (const piece of pieces) {
            const len = ((line.end - line.start) * piece.length) / totalChars;
            for (const r of map.range(line.assetId, cursor, cursor + len)) caps.push({ ...r, text: piece });
            cursor += len;
          }
        }
        caps.sort((a, b) => a.start - b.start);
        for (let i = 0; i < caps.length; i++) {
          const next = caps[i + 1];
          const end = next ? Math.min(caps[i].end, next.start) : caps[i].end;
          if (end - caps[i].start < 0.12) continue;
          const hl = (op.highlights ?? []).filter((h) => h && caps[i].text.includes(h));
          // Nudge caption slightly up if burned-in bottom text occupies this moment
          const hitsBottomBurnIn = placed.some((b) => b.fixed && b.region === "bottom" && overlapsTime(caps[i].start, end, b.start, b.end));
          const capY = hitsBottomBurnIn ? 0.62 : 0.72;
          const clip = textClip({ ...op, why: "" }, caps[i].text, caps[i].start, end, "caption-punchy", capY, hl);
          clip.aiNote = op.why || "ซับจากเสียงพูด";
          p = addClip(p, clip);
          stats.captions++;
        }
        break;
      }
      case "sfx": {
        const resolvedId = resolveSfxId(op.soundId ?? "");
        const item = findLibraryItem(resolvedId);
        if (!item) break;
        const r = primary({ ...op, end: op.start + item.duration });
        if (!r) break;
        // Audio bridge: pre-roll transition whooshes by 80ms so they glide smoothly across the visual cut
        const start = BRIDGE_SFX.has(item.id) ? Math.max(0, r.start - 0.08) : r.start;
        // Prevent harsh SFX clashes (< 0.38s apart) while preserving crisp back-to-back contrast pairs (0.5–1.0s)
        if (placedSfxTimes.some((t0) => Math.abs(t0 - start) < 0.38)) break;
        placedSfxTimes.push(start);
        const asset = libraryAssetFromItem(item);
        p = addAsset(p, asset);
        const recVol = item.meta?.recommendedVolume ?? 0.48;
        const clip = makeAudioClip(asset, start, {
          role: "sfx",
          volume: isNum(op.volume) ? clamp(op.volume, 0, 1.0) : recVol,
          fadeIn: 0.006,
          fadeOut: Math.min(0.05, item.duration * 0.2),
        }) as Omit<AudioClip, "trackId">;
        clip.aiNote = op.why || "เสียงเอฟเฟกต์จาก AI";
        p = addClip(p, clip);
        stats.sfx++;
        break;
      }
      case "music": {
        const item = findLibraryItem(op.soundId!)!;
        const asset = libraryAssetFromItem(item);
        p = addAsset(p, asset);
        const r = timeRange({ ...op, timeRef: op.timeRef === "source" ? "timeline" : op.timeRef })[0] ?? { start: 0, end: total };
        const clip = makeAudioClip(asset, r.start, {
          role: "music",
          duration: Math.max(0.5, r.end - r.start),
          volume: isNum(op.volume) ? clamp(op.volume, 0, 0.4) : 0.12,
          loop: true,
          duck: op.duck ?? true,
          fadeIn: 0.4,
          fadeOut: 1.2,
        }) as Omit<AudioClip, "trackId">;
        clip.aiNote = op.why || "เพลงประกอบจาก AI";
        p = addClip(p, clip);
        stats.music++;
        break;
      }
      case "zoom": {
        const scale = clamp(op.scale ?? 1.2, 1.02, 2);
        const fx = isNum(op.focusX) ? clamp(op.focusX / 100, 0, 1) : 0.5;
        const fy = isNum(op.focusY) ? clamp(op.focusY / 100, 0, 1) : 0.42;
        for (const r of op.timeRef === "source" ? timeRange(op) : [primary(op)].filter(Boolean) as { start: number; end: number }[]) {
          p = {
            ...p,
            clips: p.clips.map((c) => {
              if (c.type !== "video" || c.trackId !== main.id) return c;
              const a = Math.max(r.start, c.start),
                b = Math.min(r.end, c.start + c.duration);
              if (b - a < 0.2) return c;
              const la = a - c.start,
                lb = b - c.start;
              const ramp = Math.min(0.18, (lb - la) / 3);
              const keys = [...(c.zoom ?? []).filter((k) => k.t < la - 0.01 || k.t > lb + 0.01)];
              keys.push({ t: la, scale: 1, x: fx, y: fy }, { t: la + ramp, scale, x: fx, y: fy }, { t: lb - ramp, scale, x: fx, y: fy }, { t: lb, scale: 1, x: fx, y: fy });
              stats.zooms++;
              return { ...c, zoom: keys.sort((x, y) => x.t - y.t), aiNote: `${c.aiNote ?? ""} · ซูมเน้น: ${op.why}` } as Clip;
            }),
          };
        }
        break;
      }
      case "sticker": {
        const r = primary(op);
        if (!r) break;
        p = addClip(p, {
          id: uid("clp"),
          type: "sticker",
          emoji: op.emoji!,
          start: r.start,
          duration: Math.max(0.5, Math.min(total - r.start, r.end - r.start)),
          size: isNum(op.size) ? clamp(op.size, 60, 400) : 170,
          transform: { ...DEFAULT_TRANSFORM, x: isNum(op.x) ? clamp(op.x / 100, 0.06, 0.86) : 0.76, y: placeY(op, POSITIONS.upper), rotation: isNum(op.rotation) ? clamp(op.rotation, -25, 25) : 0 },
          animationIn: { type: (op.animationIn as AnimationType) ?? "pop", duration: 0.3 },
          motion: motionOf(isMotion(op.motion) ? op.motion : "wiggle", isMotion(op.motion) ? undefined : 0.25),
          aiNote: op.why || "สติกเกอร์จาก AI",
        });
        stats.stickers++;
        break;
      }
      case "image": {
        const asset = op.imageAssetId ? p.assets.find((a) => a.id === op.imageAssetId) : undefined;
        if (!asset) break; // the picture could not be found or made (the image step already warned)
        const r = primary(op);
        if (!r) break;
        const il = ctx.style?.illustrations;
        const start = r.start;
        const hold = clamp(r.end - r.start, 0.8, 8);
        const end = Math.min(total, start + Math.max(hold, il?.holdSeconds && il.holdSeconds > 0.5 ? Math.min(il.holdSeconds, 6) : 0));
        if (end - start < 0.3) break;
        // op.scale = share of the frame width the picture takes (default about a third)
        const want = isNum(op.scale) && op.scale > 0.05 ? clamp(op.scale > 1.5 ? op.scale / 100 : op.scale, 0.12, 0.9) : 0.34;
        const fr = ASPECT_SIZES[p.aspectRatio];
        const iw = asset.width || 1000,
          ih = asset.height || 1000;
        const containW = Math.min(fr.w, (fr.h * iw) / ih) / fr.w;
        const wanted: ImageFrame = op.frame && op.frame !== "none" ? (op.frame as ImageFrame) : il?.used ? il.frame : op.imageLook === "photo-cutout" ? "outline" : "shadow";
        // library photos are full rectangles, not cut-outs: without a frame they look pasted on
        const libraryPhoto = asset.credit?.source === "openverse" || asset.credit?.source === "wikimedia";
        const frame: ImageFrame = libraryPhoto && wanted === "none" ? "outline" : wanted;
        const animIn = op.animationIn ?? (il?.used && ANIMATION_LABELS[il.animationIn] && il.animationIn !== "none" ? il.animationIn : "pop");
        const motion = isMotion(op.motion) ? op.motion : il?.used ? (isMotion(il.motion) ? il.motion : null) : "float";
        p = addClip(p, {
          id: uid("clp"),
          type: "image",
          assetId: asset.id,
          name: asset.name,
          start,
          duration: end - start,
          transform: {
            ...DEFAULT_TRANSFORM,
            x: isNum(op.x) ? clamp(op.x / 100, 0.12, 0.88) : placeX(op),
            y: placeY(op, POSITIONS.upper),
            scale: want / Math.max(0.05, containW),
            rotation: isNum(op.rotation) ? clamp(op.rotation, -20, 20) : 0,
          },
          fit: "contain",
          filter: { ...DEFAULT_FILTER },
          frame,
          motion: motion ? motionOf(motion, 0.22) : undefined,
          animationIn: { type: animIn as AnimationType, duration: animIn === "swing" || animIn === "drop" ? 0.6 : 0.35 },
          animationOut: { type: (op.animationOut as AnimationType) ?? "fade", duration: 0.2 },
          aiNote: op.why || "ภาพประกอบจาก AI",
        });
        stats.images = (stats.images ?? 0) + 1;
        break;
      }
      case "effect": {
        const r = primary(op);
        if (!r) break;
        p = addClip(p, {
          id: uid("clp"),
          type: "effect",
          effect: op.effect as EffectKind,
          intensity: isNum(op.intensity) ? clamp(op.intensity, 0, 1) : 0.7,
          start: r.start,
          duration: Math.max(0.15, r.end - r.start),
          aiNote: op.why || "เอฟเฟกต์จาก AI",
        });
        stats.effects++;
        break;
      }
    }
  }
  return p;
}

/** Source↔timeline map of the current main track (for edits on an already-cut timeline). */
export function entriesFromMain(p: Project): { entries: MapEntry[]; total: number } {
  const main = mainTrack(p);
  const clips = p.clips.filter((c): c is VideoClip => c.trackId === main.id && c.type === "video").sort((a, b) => a.start - b.start);
  const entries = clips.map((c) => ({ assetId: c.assetId, from: c.trimStart, to: c.trimStart + c.duration * c.speed, tlStart: c.start, speed: c.speed, clipId: c.id }));
  const total = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  return { entries, total };
}
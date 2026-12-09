"use client";

/**
 * TemplateSpec → editable Project. Each slot becomes a placeholder image on the main
 * track (what to film + a hint), so the template is usable before any footage exists.
 * Texts, SFX, stickers and music land at their slot-relative times.
 */
import { addAsset, addClip, createProject, mainTrack, makeAudioClip, makeImageClip, makeVideoClip, uid } from "@/lib/editor/ops";
import { DEFAULT_TRANSFORM, FILTER_PRESETS, TEXT_PRESETS, ANIMATION_LABELS, TRANSITION_LABELS } from "@/lib/editor/presets";
import { ASPECT_SIZES, type AnimationType, type ImageClip, type MediaAsset, type Project, type TransitionType, type VideoClip, type ZoomKey } from "@/lib/editor/types";
import { MUSIC_LIBRARY, SFX_LIBRARY, resolveSfxId } from "@/lib/library/catalog";
import { libraryAssetFromItem } from "@/lib/ai/library-asset";
import type { SlotMotion, StickerCorner, TemplateSpec, TextPosition } from "@/lib/ai/template-spec";

const Y: Record<TextPosition, number> = { top: 0.165, upper: 0.27, middle: 0.5, lower: 0.66, bottom: 0.76 };
const CORNER: Record<StickerCorner, { x: number; y: number }> = {
  "top-left": { x: 0.2, y: 0.2 },
  "top-right": { x: 0.8, y: 0.2 },
  "bottom-left": { x: 0.2, y: 0.7 },
  "bottom-right": { x: 0.8, y: 0.7 },
  center: { x: 0.5, y: 0.5 },
};

export function motionKeys(motion: SlotMotion, d: number): ZoomKey[] | undefined {
  if (motion === "punch-in") return [{ t: 0, scale: 1, x: 0.5, y: 0.5 }, { t: Math.min(0.22, d / 3), scale: 1.16, x: 0.5, y: 0.45 }];
  if (motion === "slow-push") return [{ t: 0, scale: 1, x: 0.5, y: 0.5 }, { t: d, scale: 1.12, x: 0.5, y: 0.5 }];
  return undefined;
}

function pageFont() {
  return typeof document === "undefined" ? "sans-serif" : getComputedStyle(document.body).fontFamily || "sans-serif";
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  // Thai has no spaces between words, so break on spaces first, then by width
  const out: string[] = [];
  let line = "";
  for (const ch of Array.from(text)) {
    const next = line + ch;
    if (ctx.measureText(next).width > max && line) {
      const cut = line.lastIndexOf(" ");
      if (cut > 0) {
        out.push(line.slice(0, cut));
        line = line.slice(cut + 1) + ch;
      } else {
        out.push(line);
        line = ch;
      }
    } else line = next;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}

/** a quiet card: slot number, what to film, how */
export function drawPlaceholder(index: number, total: number, label: string, hint: string, aspect: Project["aspectRatio"]) {
  const { w: W, h: H } = ASPECT_SIZES[aspect];
  const w = Math.round(W / 2);
  const h = Math.round(H / 2);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const font = pageFont();
  ctx.fillStyle = index % 2 ? "#eef7d6" : "#e6f5ff";
  ctx.fillRect(0, 0, w, h);
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(22,25,29,0.28)";
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.setLineDash([]);
  ctx.fillStyle = "#16191d";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${Math.round(w * 0.3)}px ${font}`;
  ctx.fillText(String(index + 1), 48, h * 0.36);
  ctx.font = `500 ${Math.round(w * 0.045)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.55)";
  ctx.fillText(`ช่องที่ ${index + 1} จาก ${total}`, 50, h * 0.42);
  ctx.fillStyle = "#16191d";
  ctx.font = `600 ${Math.round(w * 0.075)}px ${font}`;
  let y = h * 0.52;
  for (const l of wrap(ctx, label, w - 100)) {
    ctx.fillText(l, 50, y);
    y += w * 0.095;
  }
  ctx.font = `400 ${Math.round(w * 0.05)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.7)";
  y += w * 0.02;
  for (const l of wrap(ctx, hint, w - 100)) {
    ctx.fillText(l, 50, y);
    y += w * 0.07;
  }
  ctx.font = `500 ${Math.round(w * 0.042)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.5)";
  ctx.fillText("แทนที่ด้วยคลิปของคุณใน Editor", 50, h - 56);
  return { url: c.toDataURL("image/jpeg", 0.86), width: w, height: h };
}

export function compileTemplate(spec: TemplateSpec, name = spec.title): Project {
  let p: Project = { ...createProject(name || "เทมเพลตใหม่"), aspectRatio: spec.aspectRatio };
  const main = mainTrack(p);
  const filter = FILTER_PRESETS[spec.filterPreset] ? { preset: spec.filterPreset, ...FILTER_PRESETS[spec.filterPreset].values } : undefined;

  // slots → placeholders on the main track
  const starts: number[] = [];
  let t = 0;
  spec.slots.forEach((slot, i) => {
    starts.push(t);
    const img = drawPlaceholder(i, spec.slots.length, slot.label, slot.hint, spec.aspectRatio);
    const asset: MediaAsset = {
      id: uid("ast"),
      kind: "image",
      name: `ช่อง ${i + 1}: ${slot.label}`,
      url: img.url,
      duration: 0,
      width: img.width,
      height: img.height,
      thumbnail: img.url,
      source: "placeholder",
      slot: { index: i, label: slot.label, hint: slot.hint },
    };
    p = addAsset(p, asset);
    const clip: ImageClip = { ...makeImageClip(asset, t, slot.duration), trackId: main.id, name: asset.name };
    if (filter) clip.filter = { ...filter };
    if (i > 0 && slot.transition !== "none" && TRANSITION_LABELS[slot.transition]) clip.transition = { type: slot.transition as TransitionType, duration: 0.35 };
    const zoom = motionKeys(slot.motion, slot.duration);
    if (zoom) clip.zoom = zoom;
    p = { ...p, clips: [...p.clips, clip] };
    t += slot.duration;
  });
  const total = t;
  const at = (slot: number, offset: number) => Math.min(Math.max(0, (starts[slot] ?? 0) + Math.max(0, offset)), Math.max(0, total - 0.3));

  for (const tx of spec.texts) {
    const preset = TEXT_PRESETS[tx.preset] ?? TEXT_PRESETS["title-tiktok"];
    const start = at(tx.slot, tx.offset);
    const anim = (ANIMATION_LABELS[tx.animationIn] ? tx.animationIn : "pop") as AnimationType;
    p = addClip(p, {
      id: uid("clp"),
      type: "text",
      name: tx.text.slice(0, 24),
      text: tx.text,
      role: preset.role,
      start,
      duration: Math.max(0.4, Math.min(tx.duration, total - start)),
      style: { ...preset.style },
      transform: { ...DEFAULT_TRANSFORM, y: Y[tx.position] ?? 0.2 },
      highlights: tx.highlights?.length ? tx.highlights : undefined,
      animationIn: { type: anim, duration: 0.35 },
    });
  }

  for (const s of spec.sfx) {
    const item = SFX_LIBRARY.find((x) => x.id === resolveSfxId(s.id));
    if (!item) continue;
    const asset = libraryAssetFromItem(item);
    p = addAsset(p, asset);
    p = addClip(p, makeAudioClip(asset, at(s.slot, s.offset), { role: "sfx", volume: item.meta?.recommendedVolume ?? 0.48 }));
  }

  for (const st of spec.stickers) {
    const start = at(st.slot, st.offset);
    p = addClip(p, {
      id: uid("clp"),
      type: "sticker",
      emoji: st.emoji,
      start,
      duration: Math.max(0.5, Math.min(st.duration, total - start)),
      size: 170,
      transform: { ...DEFAULT_TRANSFORM, ...CORNER[st.corner] },
      animationIn: { type: "pop", duration: 0.3 },
    });
  }

  const song = spec.music !== "none" ? MUSIC_LIBRARY.find((m) => m.id === spec.music) : undefined;
  if (song && total > 0) {
    const asset = libraryAssetFromItem(song);
    p = addAsset(p, asset);
    p = addClip(p, makeAudioClip(asset, 0, { role: "music", duration: total, volume: 0.32, loop: true, duck: true, fadeOut: 0.8 }));
  }
  return p;
}

/** Swap a placeholder slot for real footage, keeping the slot's length, look and motion. */
export function fillSlot(p: Project, clipId: string, asset: MediaAsset): Project {
  const old = p.clips.find((c) => c.id === clipId);
  if (!old || (old.type !== "image" && old.type !== "video")) return p;
  const slotLen = old.duration;
  // a short clip is slowed down (to half speed at most) so text timing still lines up
  const speed = asset.duration >= slotLen ? 1 : Math.max(0.5, asset.duration / slotLen);
  const base = makeVideoClip(asset, old.start, 0, Math.min(asset.duration, slotLen * speed));
  const clip: VideoClip = {
    ...base,
    trackId: old.trackId,
    speed,
    duration: Math.min(slotLen, asset.duration / speed),
    filter: old.filter,
    transition: old.transition,
    zoom: old.zoom,
    fit: "cover",
    name: asset.name,
  };
  const oldAsset = old.type === "image" ? old.assetId : null;
  let next: Project = { ...addAsset(p, asset), clips: p.clips.map((c) => (c.id === clipId ? clip : c)) };
  if (oldAsset && !next.clips.some((c) => "assetId" in c && c.assetId === oldAsset)) next = { ...next, assets: next.assets.filter((a) => a.id !== oldAsset) };
  return next;
}

/** placeholder clips on the main track, in order */
export function emptySlots(p: Project) {
  const ids = new Set(p.assets.filter((a) => a.source === "placeholder").map((a) => a.id));
  return p.clips.filter((c) => c.type === "image" && ids.has(c.assetId)).sort((a, b) => a.start - b.start);
}

/** a plain cover for templates made without footage: title, length, the slot strip */
export function drawCover(spec: TemplateSpec) {
  const w = 540;
  const h = spec.aspectRatio === "3:4" ? 720 : 960;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const font = pageFont();
  ctx.fillStyle = "#e6f5ff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#16191d";
  ctx.font = `700 ${Math.round(w * 0.1)}px ${font}`;
  let y = h * 0.2;
  for (const l of wrap(ctx, spec.title, w - 96)) {
    ctx.fillText(l, 48, y);
    y += w * 0.125;
  }
  const total = spec.slots.reduce((s, x) => s + x.duration, 0);
  ctx.font = `500 ${Math.round(w * 0.045)}px ${font}`;
  ctx.fillStyle = "rgba(22,25,29,0.6)";
  ctx.fillText(`${spec.slots.length} ช่อง · ${Math.round(total)} วิ`, 50, y + 6);
  // slot strip, widths follow each slot's length
  const top = h * 0.62;
  const bh = h * 0.2;
  let x = 48;
  const span = w - 96;
  spec.slots.forEach((s, i) => {
    const bw = Math.max(14, (s.duration / Math.max(1, total)) * span - 6);
    ctx.fillStyle = i % 2 ? "#d6eea0" : "#ffffff";
    ctx.fillRect(x, top, bw, bh);
    ctx.strokeStyle = "rgba(22,25,29,0.75)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, top, bw, bh);
    if (bw > 26) {
      ctx.fillStyle = "#16191d";
      ctx.font = `600 ${Math.round(w * 0.04)}px ${font}`;
      ctx.fillText(String(i + 1), x + 8, top + w * 0.055);
    }
    x += bw + 6;
  });
  return c.toDataURL("image/jpeg", 0.88);
}

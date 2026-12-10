"use client";

import { useEditor } from "@/lib/editor/store";
import {
  addAsset,
  addClip,
  appendToMain,
  clipsOnTrack,
  duplicateClip,
  getAsset,
  mainTrack,
  makeAudioClip,
  makeImageClip,
  makeVideoClip,
  removeClips,
  splitAt,
  uid,
} from "@/lib/editor/ops";
import { importFile, libraryAsset } from "@/lib/editor/media";
import { analyzeAudio } from "@/lib/editor/audio-analysis";
import { DEFAULT_FILTER, DEFAULT_TRANSFORM, FILTER_PRESETS, MOTION_DEFAULTS, TEXT_PRESETS } from "@/lib/editor/presets";
import { ASPECT_SIZES, type EffectKind, type ImageClip, type ImageFrame, type MediaAsset, type TextClip, type TransitionType } from "@/lib/editor/types";
import type { LibraryItem } from "@/lib/library/catalog";

const st = () => useEditor.getState();

export function ensureSignals(asset: MediaAsset) {
  if (asset.kind === "image" || asset.source === "library") return;
  const s = st();
  if (s.signals[asset.id]) return;
  s.setSignals(asset.id, "pending");
  void analyzeAudio(asset.id, asset.url).then((sig) => {
    if (sig) st().setSignals(asset.id, sig);
    else {
      const next = { ...st().signals };
      delete next[asset.id];
      useEditor.setState({ signals: next });
    }
  });
}

export async function importFiles(files: FileList | File[], opts: { addToTimeline?: boolean } = {}) {
  const errors: string[] = [];
  for (const f of Array.from(files)) {
    try {
      const asset = await importFile(f);
      st().commit((p) => {
        let next = addAsset(p, asset);
        const mainEmpty = clipsOnTrack(next, mainTrack(next).id).length === 0;
        if (opts.addToTimeline || (mainEmpty && asset.kind !== "audio")) next = appendToMain(next, asset);
        return next;
      });
      ensureSignals(asset);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  return errors;
}

export function addAssetToTimeline(asset: MediaAsset, at?: number, trackId?: string) {
  const s = st();
  const t = at ?? s.currentTime;
  if (asset.kind === "audio") {
    s.commit((p) => addClip(addAsset(p, asset), { ...makeAudioClip(asset, t), trackId }), {});
    return;
  }
  if (!trackId) {
    s.commit((p) => appendToMain(p, asset));
    return;
  }
  const clip = asset.kind === "video" ? makeVideoClip(asset, t) : makeImageClip(asset, t);
  s.commit((p) => addClip(p, { ...clip, trackId }), { select: [clip.id] });
}

export function addLibraryItem(item: LibraryItem, at?: number) {
  const asset = libraryAsset(item);
  const s = st();
  const t = at ?? s.currentTime;
  const isMusic = item.kind === "music";
  const clip = makeAudioClip(asset, isMusic ? 0 : t, {
    role: isMusic ? "music" : "sfx",
    volume: isMusic ? 0.25 : (item.meta?.recommendedVolume ?? 0.55),
    loop: isMusic,
    duck: isMusic,
    fadeIn: isMusic ? 0.5 : 0,
    fadeOut: isMusic ? 1 : 0,
  });
  if (isMusic) {
    const dur = Math.max(...s.project.clips.map((c) => c.start + c.duration), item.duration);
    clip.duration = dur;
  }
  s.commit((p) => addClip(addAsset(p, asset), clip), { select: [clip.id] });
}

export function newTextClip(presetId: string, text: string, start: number, duration = 3): Omit<TextClip, "trackId"> {
  const preset = TEXT_PRESETS[presetId] ?? TEXT_PRESETS["title-tiktok"];
  const y = preset.role === "caption" ? 0.72 : preset.role === "cta" ? 0.8 : preset.role === "price" ? 0.62 : 0.2;
  return {
    id: uid("clp"),
    type: "text",
    name: text.slice(0, 24),
    text,
    role: preset.role,
    start,
    duration,
    style: { ...preset.style },
    transform: { ...DEFAULT_TRANSFORM, y },
    animationIn: { type: preset.role === "caption" ? "none" : "pop", duration: 0.35 },
  };
}

export function addText(presetId: string, text?: string) {
  const s = st();
  const preset = TEXT_PRESETS[presetId];
  const clip = newTextClip(presetId, text ?? (preset?.role === "caption" ? "พิมพ์ซับตรงนี้" : preset?.label ?? "ข้อความ"), s.currentTime);
  s.commit((p) => addClip(p, clip), { select: [clip.id] });
}

export function addSticker(emoji: string) {
  const s = st();
  const id = uid("clp");
  s.commit(
    (p) =>
      addClip(p, {
        id,
        type: "sticker",
        emoji,
        start: s.currentTime,
        duration: 2,
        size: 160,
        transform: { ...DEFAULT_TRANSFORM, x: 0.75, y: 0.35 },
        animationIn: { type: "pop", duration: 0.3 },
      }),
    { select: [id] },
  );
}

/** how a picture of each look sits on the clip by default (the inspector can change all of it) */
const LOOK_PLACEMENT: Record<string, { frame: ImageFrame; float: boolean; width: number }> = {
  "photo-cutout": { frame: "outline", float: true, width: 0.38 },
  cartoon: { frame: "outline", float: true, width: 0.36 },
  "3d": { frame: "none", float: true, width: 0.36 },
  "flat-icon": { frame: "none", float: true, width: 0.28 },
  realistic: { frame: "polaroid", float: false, width: 0.46 },
  painting: { frame: "torn", float: false, width: 0.46 },
};

/** puts a picture over the clip at the playhead, lower right (clear of a talking face, above the captions), popping in */
export function addPicture(asset: MediaAsset, look = "photo-cutout") {
  const s = st();
  const id = uid("clp");
  const place = LOOK_PLACEMENT[look] ?? LOOK_PLACEMENT["photo-cutout"];
  const fr = ASPECT_SIZES[s.project.aspectRatio];
  const iw = asset.width || 1,
    ih = asset.height || 1;
  // a "contain" picture at scale 1 is this wide (share of the frame)
  const containW = Math.min(fr.w, (fr.h * iw) / ih) / fr.w;
  const clip: Omit<ImageClip, "trackId"> = {
    id,
    type: "image",
    assetId: asset.id,
    name: asset.name,
    start: s.currentTime,
    duration: 3,
    transform: { ...DEFAULT_TRANSFORM, x: 0.72, y: 0.56, scale: place.width / Math.max(0.05, containW) },
    fit: "contain",
    filter: { ...DEFAULT_FILTER },
    frame: place.frame,
    motion: place.float ? { type: "float", ...MOTION_DEFAULTS.float, amount: 0.22 } : undefined,
    animationIn: { type: "pop", duration: 0.35 },
    animationOut: { type: "fade", duration: 0.2 },
  };
  s.commit((p) => addClip(p.assets.some((a) => a.id === asset.id) ? p : addAsset(p, asset), clip), { select: [id] });
}

/** swaps the picture inside a placed picture clip, keeping its place, size and motion */
export function swapPicture(clipId: string, asset: MediaAsset) {
  const s = st();
  s.commit(
    (p) => {
      const q = p.assets.some((a) => a.id === asset.id) ? p : addAsset(p, asset);
      return { ...q, clips: q.clips.map((c) => (c.id === clipId && c.type === "image" ? { ...c, assetId: asset.id, name: asset.name } : c)) };
    },
    { select: [clipId] },
  );
}

export function addEffect(effect: EffectKind) {
  const s = st();
  const id = uid("clp");
  const duration = effect === "flash" ? 0.4 : effect === "zoom-pulse" ? 0.6 : 1.5;
  s.commit((p) => addClip(p, { id, type: "effect", effect, intensity: 0.8, start: s.currentTime, duration }), { select: [id] });
}

/** Applies a transition to the selected media clips, or the media clip under the playhead. */
export function applyTransition(type: TransitionType, duration = 0.4) {
  const s = st();
  let ids = s.selection.filter((id) => {
    const c = s.project.clips.find((x) => x.id === id);
    return c?.type === "video" || c?.type === "image";
  });
  if (ids.length === 0) {
    const c = s.project.clips.find(
      (x) => (x.type === "video" || x.type === "image") && x.start <= s.currentTime && s.currentTime < x.start + x.duration,
    );
    if (c) ids = [c.id];
  }
  if (!ids.length) return false;
  s.commit((p) => ({
    ...p,
    clips: p.clips.map((c) => (ids.includes(c.id) && (c.type === "video" || c.type === "image") ? { ...c, transition: { type, duration } } : c)),
  }));
  return true;
}

export function applyFilter(presetId: string, all = false) {
  const s = st();
  const preset = FILTER_PRESETS[presetId];
  if (!preset) return;
  const targetIds = all ? null : s.selection;
  s.commit((p) => ({
    ...p,
    clips: p.clips.map((c) =>
      (c.type === "video" || c.type === "image") && (!targetIds || targetIds.length === 0 || targetIds.includes(c.id))
        ? { ...c, filter: { preset: presetId, ...preset.values } }
        : c,
    ),
  }));
}

export function splitSelectionAtPlayhead() {
  const s = st();
  s.commit((p) => splitAt(p, s.currentTime, s.selection));
}

export function deleteSelection() {
  const s = st();
  if (!s.selection.length) return;
  const locked = new Set(s.project.tracks.filter((t) => t.locked).map((t) => t.id));
  const ids = s.selection.filter((id) => !locked.has(s.project.clips.find((c) => c.id === id)?.trackId ?? ""));
  s.commit((p) => removeClips(p, ids), { select: [] });
}

export function duplicateSelection() {
  const s = st();
  if (s.selection.length !== 1) return;
  s.commit((p) => duplicateClip(p, s.selection[0]));
}

export function assetName(id: string) {
  return getAsset(st().project, id)?.name ?? "";
}

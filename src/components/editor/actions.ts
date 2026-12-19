"use client";

import { TRANSITION_DEFAULT, TRANSITION_MIN, cutInto, cutsOf, isPictureClip, maxTransition, nearestCut, transitionSpan, type Cut, type PictureClip } from "@/lib/editor/transitions";
import { useEditor } from "@/lib/editor/store";
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import {
  addAsset,
  addClip,
  addMarker,
  addTrack,
  appendToMain,
  clipsOnTrack,
  compactMain,
  cutSide,
  duplicateClip,
  getAsset,
  findTrackFor,
  insertFreeze,
  mainCoversTime,
  mainTrack,
  makeAudioClip,
  makeImageClip,
  makeVideoClip,
  pasteClips,
  projectDuration,
  removeClips,
  removeTrack,
  shiftTrack,
  sourceTimeAt,
  splitAt,
  uid,
} from "@/lib/editor/ops";
import { importFile, libraryAsset } from "@/lib/editor/media";
import { getAssetPrompt } from "@/lib/studio/intake";
import { blobForAsset } from "@/lib/editor/persist";
import { analyzeAudio } from "@/lib/editor/audio-analysis";
import { clipTime, propAt, writeValues } from "@/lib/editor/keyframes";
import { fmtClock, roundTime, tickFor } from "@/lib/editor/timescale";
import { DEFAULT_FILTER, DEFAULT_TRANSFORM, FILTER_PRESETS, MOTION_DEFAULTS, textPreset } from "@/lib/editor/presets";
import {
  ASPECT_SIZES,
  clipEnd,
  type Clip,
  type EffectKind,
  type ImageClip,
  type ImageFrame,
  type MediaAsset,
  type Project,
  type TextClip,
  type TrackKind,
  type TransitionType,
  type VideoClip,
} from "@/lib/editor/types";
import { findLibraryItem, type LibraryItem } from "@/lib/library/catalog";
import { TECHNIQUE_LABELS, TECHNIQUE_SOUND, applyTechnique, type TechniqueId, type TechniqueOptions } from "@/lib/editor/techniques";

const st = () => useEditor.getState();

export function ensureSignals(asset: MediaAsset) {
  if (asset.kind === "image" || asset.source === "library" || !asset.url) return;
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

export async function importFiles(files: FileList | File[], opts: { addToTimeline?: boolean; prompts?: (string | undefined)[] } = {}) {
  const errors: string[] = [];
  const arr = Array.from(files);
  for (let i = 0; i < arr.length; i++) {
    const f = arr[i];
    try {
      const asset = await importFile(f);
      const userPrompt = (opts.prompts?.[i] ?? getAssetPrompt(f))?.trim() || undefined;
      const withPrompt: MediaAsset = userPrompt ? { ...asset, userPrompt } : asset;
      st().commit((p) => {
        let next = addAsset(p, withPrompt);
        const mainEmpty = clipsOnTrack(next, mainTrack(next).id).length === 0;
        if (opts.addToTimeline || (mainEmpty && withPrompt.kind !== "audio")) next = appendToMain(next, withPrompt);
        return next;
      });
      ensureSignals(withPrompt);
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
  // a picture added where the main clip is playing goes on a layer above it, not after the clip
  if (!trackId && asset.kind === "image" && mainCoversTime(s.project, t)) {
    addAssetAsLayer(asset, t);
    return;
  }
  if (!trackId) {
    s.commit((p) => appendToMain(p, asset));
    return;
  }
  const clip = asset.kind === "video" ? makeVideoClip(asset, t) : makeImageClip(asset, t);
  s.commit((p) => addClip(p, { ...clip, trackId }), { select: [clip.id] });
}

/**
 * Puts a picture or video on a layer (row) above the main clip, starting at `at`.
 * `trackId` asks for that row when it is free at that time; `newRow` always makes a fresh row
 * just above the main video. Otherwise the free overlay row closest to the main clip is used,
 * or a new one is made.
 */
export function addAssetAsLayer(asset: MediaAsset, at?: number, opts: { trackId?: string; newRow?: boolean } = {}) {
  if (asset.kind === "audio") return addAssetToTimeline(asset, at);
  const s = st();
  const t = at ?? s.currentTime;
  const base = asset.kind === "video" ? makeVideoClip(asset, t) : makeImageClip(asset, t);
  // a picture lands as a framed picture over the footage instead of a full-frame cover that hides it
  const clip = asset.kind === "image" ? { ...base, fit: "contain" as const, transform: { ...base.transform, scale: 0.6 } } : base;
  let rowName = "";
  let made = false;
  s.commit(
    (p0) => {
      const p = p0.assets.some((a) => a.id === asset.id) ? p0 : addAsset(p0, asset);
      let project: Project, rowId: string;
      if (opts.newRow) {
        const r = addTrack(p, "overlay");
        project = r.project;
        rowId = r.track.id;
      } else {
        const r = findTrackFor(p, "overlay", t, t + clip.duration, opts.trackId);
        project = r.project;
        rowId = r.trackId;
      }
      made = project.tracks.length > p.tracks.length;
      rowName = project.tracks.find((x) => x.id === rowId)?.name ?? "";
      return { ...project, clips: [...project.clips, { ...clip, trackId: rowId } as Clip] };
    },
    { select: [clip.id] },
  );
  s.say(made ? `เพิ่มแถวใหม่ “${rowName}” เหนือคลิปหลักแล้ว` : `วางบนแถว “${rowName}” เหนือคลิปหลักแล้ว`);
}

/** Adds an empty row (track) of this kind to the timeline. */
export function addEmptyTrack(kind: Exclude<TrackKind, "video">) {
  const s = st();
  let rowName = "";
  s.commit((p) => {
    const r = addTrack(p, kind);
    rowName = r.track.name;
    return r.project;
  });
  s.say(`เพิ่มแถว “${rowName}” แล้ว ลากสื่อมาวางในแถวนี้ได้เลย`);
}

/** Removes a row that holds no clips. */
export function removeEmptyTrack(trackId: string) {
  st().commit((p) => removeTrack(p, trackId));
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
    // music runs the length of the clip being edited (it loops, or is cut with its fade-out);
    // on an empty timeline it keeps its own length
    const end = Math.max(0, ...s.project.clips.map((c) => c.start + c.duration));
    clip.duration = end > 0 ? end : item.duration;
  }
  s.commit((p) => addClip(addAsset(p, asset), clip), { select: [clip.id] });
}

export function newTextClip(presetId: string, text: string, start: number, duration = 3): Omit<TextClip, "trackId"> {
  const preset = textPreset(presetId);
  const y = preset.role === "caption" ? 0.64 : preset.role === "cta" ? 0.8 : preset.role === "price" ? 0.62 : 0.2;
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
    animationIn: { type: preset.role === "caption" ? "none" : "fade", duration: 0.2 },
  };
}

export function addText(presetId: string, text?: string) {
  const s = st();
  const preset = textPreset(presetId);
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
export function addPicture(asset: MediaAsset, look = "photo-cutout", at?: number) {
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
    start: at ?? s.currentTime,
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

const span = (b: PictureClip, wanted: number) => Math.max(TRANSITION_MIN, Math.min(maxTransition(b), wanted));

/** shows a cut: plays from just before it to just after its transition */
export function previewCut(clipId: string) {
  const s = st();
  const b = s.project.clips.find((c) => c.id === clipId);
  if (!b || !isPictureClip(b)) return;
  s.playRange(b.start - 0.9, b.start + Math.max(0.3, transitionSpan(b)) + 0.5, b.start);
}

/** the cut a transition goes to when none is picked: the one picked before, else the one nearest the playhead (main row first) */
export function currentCut(): Cut | undefined {
  const s = st();
  const picked = s.cut ? cutInto(s.project, s.cut) : undefined;
  if (picked) return picked;
  const main = s.project.tracks.find((t) => t.kind === "video")?.id;
  return nearestCut(s.project, s.currentTime, main) ?? nearestCut(s.project, s.currentTime);
}

/**
 * Puts a transition on the cut being worked on (see currentCut). With no cut anywhere it goes on the
 * start of the selected picture clip, or the one under the playhead, which then comes in over the background.
 * Returns the clip it went on, or null when there is nothing to put it on.
 */
export function applyTransition(type: TransitionType, duration?: number): PictureClip | null {
  const s = st();
  const cut = currentCut();
  let target: PictureClip | undefined = cut?.b;
  if (!target) {
    const own = s.project.clips.filter(isPictureClip);
    target = own.find((c) => s.selection.includes(c.id)) ?? own.find((c) => c.start <= s.currentTime && s.currentTime < c.start + c.duration);
  }
  if (!target) return null;
  const id = target.id;
  const len = span(target, duration ?? target.transition?.duration ?? TRANSITION_DEFAULT);
  s.commit((p) => ({
    ...p,
    clips: p.clips.map((c) => {
      if (c.id !== id || !isPictureClip(c)) return c;
      if (type !== "none") return { ...c, transition: { type, duration: len } };
      const { transition: _gone, ...rest } = c;
      return rest as Clip;
    }),
  }));
  if (cut) st().selectCut(id);
  if (type !== "none") previewCut(id);
  return target;
}

/** the same transition on every cut of the project; returns how many cuts got it */
export function applyTransitionEverywhere(type: TransitionType, duration: number): number {
  const s = st();
  const ids = new Set(cutsOf(s.project).map((c) => c.b.id));
  if (!ids.size) return 0;
  s.commit((p) => ({
    ...p,
    clips: p.clips.map((c) => {
      if (!ids.has(c.id) || !isPictureClip(c)) return c;
      if (type !== "none") return { ...c, transition: { type, duration: span(c, duration) } };
      const { transition: _gone, ...rest } = c;
      return rest as Clip;
    }),
  }));
  return ids.size;
}

/** changes how long the transition into a clip runs (`live` while a slider is dragged) */
export function setTransitionLength(clipId: string, duration: number, live = false) {
  const fn = (p: Project) => ({
    ...p,
    clips: p.clips.map((c) => (c.id === clipId && isPictureClip(c) && c.transition ? { ...c, transition: { ...c.transition, duration: span(c, duration) } } : c)),
  });
  if (live) st().live(fn);
  else st().commit(fn);
}

/**
 * One-press technique on the selected clip at the playhead (keyframes and graph written for the user),
 * optionally with its sound, as one undo step; then plays the move once. Returns a line saying what happened.
 */
export function runTechnique(clipId: string, id: TechniqueId, o: Omit<TechniqueOptions, "fill">, withSound: boolean): string {
  const s = st();
  const clip = s.project.clips.find((c) => c.id === clipId);
  if (!clip) return "";
  const fill = clip.trackId === mainTrack(s.project).id && (clip.type === "video" || clip.type === "image") && clip.fit === "cover";
  const done = applyTechnique(clip, id, clipTime(clip, s.currentTime), { ...o, fill });
  if (!done) return id === "punch-out" ? "ตรงนี้ภาพอยู่ที่เดิมอยู่แล้ว ไม่มีอะไรให้ซูมออก" : "ตรงนี้ภาพอยู่ตรงจุดนั้นอยู่แล้ว";
  const item = withSound && TECHNIQUE_SOUND[id] ? findLibraryItem(TECHNIQUE_SOUND[id]!) : undefined;
  const at = clip.start + done.from;
  s.commit((p) => {
    let next: Project = { ...p, clips: p.clips.map((c) => (c.id === clipId ? done.clip : c)) };
    if (item) {
      const asset = libraryAsset(item);
      // the sound starts a hair early, so its attack lands on the fastest part of the move
      next = addClip(addAsset(next, asset), makeAudioClip(asset, Math.max(0, at - 0.04), { role: "sfx", volume: item.meta?.recommendedVolume ?? 0.5 }));
    }
    return next;
  });
  if (id !== "slow-zoom") st().playRange(at - 0.5, clip.start + done.to + 0.6, clip.start + done.to);
  return `วาง “${TECHNIQUE_LABELS[id]}” ที่ ${fmtClock(at, 2)} แล้ว${item ? " พร้อมเสียงประกอบ" : ""}`;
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

/* ------------------------------ timeline tools ------------------------------ */

const lockedTracks = (p: Project) => new Set(p.tracks.filter((t) => t.locked).map((t) => t.id));

/** selected clips that may be edited (not on a locked track) */
function editable(): Clip[] {
  const s = st();
  const locked = lockedTracks(s.project);
  return s.project.clips.filter((c) => s.selection.includes(c.id) && !locked.has(c.trackId));
}

/** what a cutting tool works on: the selection, or with nothing selected the main-track clip under the playhead */
function cutTargets(): Clip[] {
  const s = st();
  const sel = editable();
  if (sel.length || s.selection.length) return sel;
  const main = mainTrack(s.project);
  if (main.locked) return [];
  const under = s.project.clips.find((c) => c.trackId === main.id && c.start < s.currentTime && clipEnd(c) > s.currentTime);
  return under ? [under] : [];
}

/**
 * What a cut at the playhead works on: the selected clips the playhead is inside. When the
 * selection sits somewhere else (or is empty) the cut still lands where the user is looking:
 * on everything under the playhead, or with `mainOnly` just the main-track clip.
 */
function underPlayhead(mainOnly: boolean): Clip[] {
  const s = st();
  const t = s.currentTime;
  const locked = lockedTracks(s.project);
  const spans = (c: Clip) => !locked.has(c.trackId) && c.start < t - 0.03 && clipEnd(c) > t + 0.03;
  const chosen = s.project.clips.filter((c) => s.selection.includes(c.id) && spans(c));
  if (chosen.length) return chosen;
  const main = mainTrack(s.project).id;
  return s.project.clips.filter((c) => spans(c) && (!mainOnly || c.trackId === main));
}

const settle = (p: Project) => (st().magnet ? compactMain(p) : p);

/**
 * After a main-track clip changed length: with the magnet on the track closes up; with it off
 * the clips that follow are pushed along, so the main track never overlaps itself.
 */
export function fitMain(p: Project, clipId: string): Project {
  const main = mainTrack(p);
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || c.trackId !== main.id) return p;
  if (st().magnet) return compactMain(p);
  const after = p.clips.filter((x) => x.trackId === main.id && x.id !== c.id && x.start >= c.start).sort((a, b) => a.start - b.start)[0];
  return after && after.start < clipEnd(c) - 1e-4 ? shiftTrack(p, main.id, after.start, clipEnd(c) - after.start) : p;
}

export function splitSelectionAtPlayhead() {
  const s = st();
  const ids = underPlayhead(false).map((c) => c.id);
  if (!ids.length) return s.say("วางหัวอ่านไว้กลางคลิปที่จะตัดก่อน");
  s.commit((p) => splitAt(p, s.currentTime, ids));
}

/** blade tool: cut one clip at the time that was clicked */
export function splitClipAt(clipId: string, t: number) {
  const s = st();
  const c = s.project.clips.find((x) => x.id === clipId);
  if (!c || lockedTracks(s.project).has(c.trackId)) return;
  s.commit((p) => splitAt(p, t, [clipId]));
}

/** removes the part of the clip before ("left") or after ("right") the playhead */
export function deleteSide(side: "left" | "right") {
  const s = st();
  const t = s.currentTime;
  const targets = underPlayhead(true);
  if (!targets.length) return s.say("วางหัวอ่านไว้กลางคลิปที่จะตัดก่อน");
  const main = mainTrack(s.project).id;
  const first = targets[0];
  s.commit((p) => settle(cutSide(p, targets.map((c) => c.id), t, side)));
  // after a left cut on the main track the rest slides back: follow it so the playhead stays on the same picture
  if (side === "left" && st().magnet && first.trackId === main) {
    const now = st().project.clips.find((c) => c.id === first.id);
    if (now) st().setTime(now.start);
  }
}

export function deleteSelection() {
  const s = st();
  // a picked cut and no clip: Delete takes its transition off
  if (!s.selection.length && s.cut) {
    const b = cutInto(s.project, s.cut)?.b;
    if (b?.transition && b.transition.type !== "none") applyTransition("none");
    return;
  }
  if (!s.selection.length) return;
  const ids = editable().map((c) => c.id);
  if (!ids.length) return s.say("แทร็กนี้ล็อกอยู่ ปลดล็อกก่อนจึงจะลบได้");
  s.commit((p) => removeClips(p, ids, { ripple: s.magnet ? undefined : false }), { select: [] });
}

/**
 * Takes the sound of the selected video clips out into sound clips of their own, at the same time and with the
 * same trim, speed, level and fades; the pictures go silent. One undo step.
 */
export function detachAudio() {
  const s = st();
  const clips = editable().filter((c): c is VideoClip => c.type === "video" && !c.muted && s.project.assets.find((a) => a.id === c.assetId)?.hasAudio !== false);
  if (!clips.length) return s.say("เลือกคลิปวิดีโอที่มีเสียงก่อน");
  const made: string[] = [];
  s.commit(
    (p) =>
      clips.reduce((q, c) => {
        const asset = q.assets.find((a) => a.id === c.assetId);
        if (!asset) return q;
        const sound = makeAudioClip(asset, c.start, {
          duration: c.duration,
          trimStart: c.trimStart,
          speed: c.speed,
          volume: c.volume,
          fadeIn: c.fadeIn,
          fadeOut: c.fadeOut,
          role: "voice",
          ...(c.keys?.volume?.length ? { keys: { volume: c.keys.volume } } : {}),
        });
        made.push(sound.id);
        const next = addClip(q, sound);
        return { ...next, clips: next.clips.map((x) => (x.id === c.id ? ({ ...x, muted: true } as Clip) : x)) };
      }, p),
    {},
  );
  st().select(made);
  s.say(made.length > 1 ? `แยกเสียง ${made.length} คลิปลงแถวเสียงแล้ว` : "แยกเสียงลงแถวเสียงแล้ว");
}

/**
 * Puts another file inside a clip and keeps everything done to it: place on the timeline, size, colour,
 * keyframes, transition, text over it. A shorter file shortens the clip; it never stretches.
 */
export async function replaceClipMedia(clipId: string, file: File) {
  const s = st();
  const clip = s.project.clips.find((c) => c.id === clipId);
  if (!clip || (clip.type !== "video" && clip.type !== "image" && clip.type !== "audio")) return;
  let asset: MediaAsset;
  try {
    asset = await importFile(file);
  } catch (e) {
    return s.say((e as Error).message);
  }
  if (asset.kind !== clip.type) {
    const want = clip.type === "video" ? "ไฟล์วิดีโอ" : clip.type === "image" ? "ไฟล์รูป" : "ไฟล์เสียง";
    return s.say(`คลิปนี้ต้องแทนด้วย${want}`);
  }
  let short = false;
  st().commit(
    (p) => {
      const q = addAsset(p, asset);
      return settle({
        ...q,
        clips: q.clips.map((c) => {
          if (c.id !== clipId) return c;
          if (c.type === "image") return { ...c, assetId: asset.id, name: asset.name };
          if (c.type !== "video" && c.type !== "audio") return c;
          if (c.type === "audio" && c.loop) return { ...c, assetId: asset.id, name: asset.name, trimStart: 0 };
          // the same stretch of the new file when it has it, else as much as it has from its start
          const need = c.duration * c.speed;
          const trimStart = asset.duration >= c.trimStart + need ? c.trimStart : Math.max(0, Math.min(c.trimStart, asset.duration - need));
          const duration = Math.max(0.1, Math.min(c.duration, (asset.duration - trimStart) / c.speed));
          short = duration < c.duration - 1e-3;
          return { ...c, assetId: asset.id, name: asset.name, trimStart, duration };
        }),
      });
    },
    { select: [clipId] },
  );
  ensureSignals(asset);
  st().say(short ? "แทนที่แล้ว คลิปสั้นลงตามไฟล์ใหม่" : "แทนที่คลิปแล้ว");
}

/** opens the file picker for the one selected clip and replaces its media */
export function pickReplacement() {
  const s = st();
  const clip = editable().find((c) => c.type === "video" || c.type === "image" || c.type === "audio");
  if (!clip || s.selection.length !== 1) return s.say("เลือกคลิปที่จะแทนที่ทีละคลิป");
  const input = document.createElement("input");
  input.type = "file";
  input.accept = clip.type === "video" ? "video/*" : clip.type === "image" ? "image/*" : "audio/*";
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) void replaceClipMedia(clip.id, f);
  };
  input.click();
}

export function duplicateSelection() {
  const s = st();
  const clips = editable().sort((a, b) => b.start - a.start);
  if (!clips.length) return;
  const before = new Set(s.project.clips.map((c) => c.id));
  s.commit((p) => settle(clips.reduce((q, c) => duplicateClip(q, c.id), p)));
  st().select(st().project.clips.filter((c) => !before.has(c.id)).map((c) => c.id));
}

export function copySelection() {
  const s = st();
  const clips = s.project.clips.filter((c) => s.selection.includes(c.id));
  if (!clips.length) return;
  s.setClipboard(structuredClone(clips));
  s.say(`คัดลอก ${clips.length} ชิ้นแล้ว วางที่หัวอ่านได้`);
}

export function cutSelection() {
  const s = st();
  const clips = editable();
  if (!clips.length) return;
  s.setClipboard(structuredClone(clips));
  s.commit((p) => removeClips(p, clips.map((c) => c.id), { ripple: s.magnet ? undefined : false }), { select: [] });
}

export function pasteClipboard() {
  const s = st();
  if (!s.clipboard.length) return s.say("ยังไม่ได้คัดลอกอะไร");
  let ids: string[] = [];
  s.commit((p) => {
    const [next, pasted] = pasteClips(p, s.clipboard, s.currentTime);
    ids = pasted;
    return pasted.length ? settle(next) : p;
  });
  if (ids.length) st().select(ids);
  else s.say("วางไม่ได้ ไฟล์ของคลิปที่คัดลอกไม่อยู่ในโปรเจกต์นี้แล้ว");
}

export function selectAll() {
  const s = st();
  s.select(s.project.clips.map((c) => c.id));
}

/** mirror / quarter-turn the selected pictures (video and image clips) */
export function mirrorSelection() {
  const s = st();
  const ids = new Set(cutTargets().filter((c) => c.type === "video" || c.type === "image").map((c) => c.id));
  if (!ids.size) return s.say("เลือกคลิปวิดีโอหรือรูปก่อน");
  s.commit((p) => ({ ...p, clips: p.clips.map((c) => (ids.has(c.id) && (c.type === "video" || c.type === "image") ? { ...c, flipH: !c.flipH } : c)) }));
}

export function rotateSelection() {
  const s = st();
  const ids = new Set(cutTargets().filter((c) => "transform" in c).map((c) => c.id));
  if (!ids.size) return s.say("เลือกคลิปที่จะหมุนก่อน");
  s.commit((p) => ({
    ...p,
    clips: p.clips.map((c) => {
      if (!ids.has(c.id) || !("transform" in c)) return c;
      // a clip whose rotation is keyframed gets the quarter turn as a key at the playhead
      const lt = clipTime(c, s.currentTime);
      return writeValues(c, lt, { rotation: ((Math.round((propAt(c, "rotation", lt) ?? 0) / 90) + 1) * 90) % 360 });
    }),
  }));
}

/** opens the speed controls of the selected clip (or the one under the playhead) */
export function openSpeed() {
  const s = st();
  const c = cutTargets().find((x) => x.type === "video" || x.type === "audio");
  if (!c) return s.say("เลือกคลิปวิดีโอหรือเสียงก่อน");
  s.select([c.id]);
  s.setInspectorTab("speed");
  editorApi.openInspector?.();
}

/** opens the colour controls of the selected picture (or the one under the playhead) */
export function openColour() {
  const s = st();
  const c = cutTargets().find((x) => x.type === "video" || x.type === "image");
  if (!c) return s.say("เลือกคลิปวิดีโอหรือรูปก่อน");
  s.select([c.id]);
  s.setInspectorTab("adjust");
  editorApi.openInspector?.();
}

/** mutes the selected clips, or brings their sound back when all of them are silent already */
export function muteSelection() {
  const s = st();
  const hits = cutTargets().filter((c) => c.type === "video" || c.type === "audio");
  if (!hits.length) return s.say("เลือกคลิปวิดีโอหรือเสียงก่อน");
  const ids = new Set(hits.map((c) => c.id));
  const muted = !hits.every((c) => "muted" in c && c.muted);
  s.commit((p) => ({ ...p, clips: p.clips.map((c) => (ids.has(c.id) && (c.type === "video" || c.type === "audio") ? { ...c, muted } : c)) }));
  s.say(muted ? "ปิดเสียงคลิปแล้ว" : "เปิดเสียงคลิปแล้ว");
}

/** opens the crop controls for the selected picture */
export function openCrop() {
  const s = st();
  const c = cutTargets().find((x) => x.type === "video" || x.type === "image");
  if (!c) return s.say("เลือกคลิปวิดีโอหรือรูปก่อน");
  s.select([c.id]);
  s.setInspectorTab("basic");
  useEditor.setState({ cropOpen: true });
  editorApi.openInspector?.();
}

/**
 * Freeze frame: decodes the exact frame under the playhead (the same decoder the export uses),
 * keeps it as a picture in the project and holds it for 3 seconds between the two halves of the clip.
 */
export async function freezeFrame(): Promise<void> {
  const s = st();
  const t = s.currentTime;
  const locked = lockedTracks(s.project);
  const main = mainTrack(s.project).id;
  const here = (c: Clip): c is VideoClip => c.type === "video" && !locked.has(c.trackId) && c.start <= t && clipEnd(c) >= t;
  // the selected video under the playhead, else the main-track video there
  const clip = s.project.clips.filter(here).find((c) => s.selection.includes(c.id)) ?? s.project.clips.filter(here).find((c) => c.trackId === main);
  if (!clip) return s.say("วางหัวอ่านบนคลิปวิดีโอที่จะหยุดภาพก่อน");
  const asset = getAsset(s.project, clip.assetId);
  if (!asset) return;
  const input = new Input({ source: new BlobSource(await blobForAsset(asset.id, asset.url)), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return s.say("อ่านภาพจากคลิปนี้ไม่ได้");
    const sink = new CanvasSink(track, { poolSize: 1 });
    const end = Math.max(0, asset.duration - 0.05);
    const frame = await sink.getCanvas(Math.max(0, Math.min(end, sourceTimeAt(clip, Math.min(t, clipEnd(clip) - 1 / s.project.fps)))));
    if (!frame) return s.say("อ่านภาพจากคลิปนี้ไม่ได้");
    const cv = frame.canvas;
    const blob =
      "convertToBlob" in cv
        ? await cv.convertToBlob({ type: "image/jpeg", quality: 0.95 })
        : await new Promise<Blob | null>((res) => (cv as HTMLCanvasElement).toBlob(res, "image/jpeg", 0.95));
    if (!blob) return s.say("สร้างภาพนิ่งไม่สำเร็จ");
    const still = await importFile(new File([blob], `ภาพนิ่ง ${asset.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" }));
    let holdId: string | null = null;
    st().commit((p) => {
      const [next, id] = insertFreeze(p, clip.id, t, still);
      holdId = id;
      return next;
    });
    if (holdId) st().select([holdId]);
  } finally {
    input.dispose();
  }
}

export function addMarkerAtPlayhead() {
  const s = st();
  const before = s.project.markers?.length ?? 0;
  s.commit((p) => addMarker(p, s.currentTime));
  if ((st().project.markers?.length ?? 0) === before) s.say("มีหมุดอยู่ตรงนี้แล้ว");
}

/** jumps to the previous / next cut (a clip edge or a marker) */
export function jumpToCut(dir: -1 | 1) {
  const s = st();
  const pts = [0, projectDuration(s.project), ...s.project.clips.flatMap((c) => [c.start, clipEnd(c)]), ...(s.project.markers ?? []).map((m) => m.t)];
  const t = s.currentTime;
  const next = dir > 0 ? Math.min(...pts.filter((x) => x > t + 0.01), Infinity) : Math.max(...pts.filter((x) => x < t - 0.01), -Infinity);
  if (Number.isFinite(next)) s.setTime(next);
}

export function togglePlay() {
  const s = st();
  if (!s.playing && s.currentTime >= projectDuration(s.project) - 0.05) s.setTime(0);
  s.setPlaying(!s.playing);
}

export function stepFrames(n: number) {
  const s = st();
  s.setPlaying(false);
  // land on the frame grid, so repeated steps do not drift (15 frames at 30 fps is exactly half a second)
  const fps = s.project.fps;
  s.setTime(Math.round(s.currentTime * fps + n) / fps);
}

/** one small mark of the ruler, whatever the zoom: from whole seconds down to 0.000001 s */
export function stepTick(n: number) {
  const s = st();
  s.setPlaying(false);
  const { step, minor } = tickFor(s.pxPerSec);
  const unit = step / minor;
  s.setTime(roundTime((Math.round(s.currentTime / unit) + n) * unit));
}

export function zoomTimeline(factor: number) {
  const s = st();
  s.setPxPerSec(s.pxPerSec * factor);
}

/** things only a mounted component can do (it knows its own size); the component registers them */
export const editorApi: {
  fitTimeline?: () => void;
  toggleFullscreen?: () => void;
  /** on a small screen the settings are a sheet; on a wide one they are always on show and this does nothing */
  openInspector?: () => void;
  /** shows a page of the library (on a phone, as a sheet) */
  openPage?: (page: string) => void;
  /** the player's own zoom: a factor, or back to the whole picture */
  zoomPreview?: (factor: number) => void;
  fitPreview?: () => void;
} = {};

export function assetName(id: string) {
  return getAsset(st().project, id)?.name ?? "";
}

/**
 * Pure timeline operations. Every function takes a Project and returns a NEW Project.
 * The UI and the AI compiler both go through these, so a human edit and an AI edit
 * behave identically.
 */
import type { AudioClip, Clip, MediaAsset, Project, Track, TrackKind, VideoClip } from "./types";
import { clipEnd } from "./types";
import { DEFAULT_FILTER, DEFAULT_TRANSFORM } from "./presets";

export const uid = (p = "id") => `${p}_${crypto.randomUUID().slice(0, 8)}`;
const EPS = 1e-4;

/** `fixedIds` keeps ids deterministic (no crypto) — used for the SSR-safe initial state. */
export function createProject(name = "โปรเจกต์ใหม่", fixedIds = false): Project {
  return {
    id: fixedIds ? "prj_initial" : uid("prj"),
    name,
    aspectRatio: "9:16",
    fps: 30,
    background: "#000000",
    tracks: [
      { id: fixedIds ? "trk_main" : uid("trk"), kind: "video", name: "วิดีโอหลัก", muted: false, hidden: false, locked: false },
      { id: fixedIds ? "trk_audio" : uid("trk"), kind: "audio", name: "เสียง", muted: false, hidden: false, locked: false },
    ],
    clips: [],
    assets: [],
  };
}

export const projectDuration = (p: Project) => p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);

export const mainTrack = (p: Project) => p.tracks.find((t) => t.kind === "video")!;

export const clipsOnTrack = (p: Project, trackId: string) =>
  p.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);

export const getAsset = (p: Project, id: string) => p.assets.find((a) => a.id === id);

export function trackKindFor(clip: Pick<Clip, "type">): TrackKind {
  switch (clip.type) {
    case "video":
    case "image":
      return "overlay";
    case "audio":
      return "audio";
    case "text":
    case "sticker":
      return "text";
    case "effect":
      return "effect";
  }
}

function insertTrack(p: Project, kind: TrackKind, name?: string): { project: Project; track: Track } {
  const track: Track = {
    id: uid("trk"),
    kind,
    name: name ?? { video: "วิดีโอ", overlay: "ซ้อนภาพ", text: "ข้อความ", audio: "เสียง", effect: "เอฟเฟกต์" }[kind],
    muted: false,
    hidden: false,
    locked: false,
  };
  const tracks = [...p.tracks];
  const mainIdx = tracks.findIndex((t) => t.kind === "video");
  let idx: number;
  if (kind === "audio") idx = tracks.length;
  else if (kind === "overlay") idx = mainIdx; // just above main video
  else if (kind === "effect") idx = 0;
  else {
    // text: above overlays, below effects
    const firstNonEffect = tracks.findIndex((t) => t.kind !== "effect");
    idx = firstNonEffect === -1 ? 0 : firstNonEffect;
  }
  tracks.splice(idx, 0, track);
  return { project: { ...p, tracks }, track };
}

export function isFree(p: Project, trackId: string, start: number, end: number, ignoreId?: string) {
  return !p.clips.some((c) => c.trackId === trackId && c.id !== ignoreId && c.start < end - EPS && clipEnd(c) > start + EPS);
}

/** Finds (or creates) a track where [start,end) is free. */
export function findTrackFor(p: Project, kind: TrackKind, start: number, end: number, preferTrackId?: string) {
  if (preferTrackId) {
    const t = p.tracks.find((x) => x.id === preferTrackId);
    if (t && isFree(p, t.id, start, end)) return { project: p, trackId: t.id };
  }
  const candidates = p.tracks.filter((t) => t.kind === kind && !t.locked);
  // text/overlay tracks: prefer the one closest to main track (search bottom-up)
  const ordered = kind === "text" || kind === "overlay" || kind === "effect" ? [...candidates].reverse() : candidates;
  for (const t of ordered) if (isFree(p, t.id, start, end)) return { project: p, trackId: t.id };
  const { project, track } = insertTrack(p, kind);
  return { project, trackId: track.id };
}

export function addAsset(p: Project, asset: MediaAsset): Project {
  if (p.assets.some((a) => a.id === asset.id)) return p;
  return { ...p, assets: [...p.assets, asset] };
}

/** Adds a clip. If trackId is missing or occupied, a suitable track is found/created. */
/** Omit that distributes over the Clip union (plain Omit collapses it). */
export type NewClip = Clip extends infer C ? (C extends Clip ? Omit<C, "trackId"> & { trackId?: string } : never) : never;

export function addClip(p: Project, clip: NewClip): Project {
  const kind = clip.type === "video" && (!clip.trackId || p.tracks.find((t) => t.id === clip.trackId)?.kind === "video") ? "video" : trackKindFor(clip);
  const r = findTrackFor(p, kind, clip.start, clip.start + clip.duration, clip.trackId);
  return { ...r.project, clips: [...r.project.clips, { ...clip, trackId: r.trackId } as Clip] };
}

/** Appends a media asset to the end of the main video track (CapCut "add to main track"). */
export function appendToMain(p: Project, asset: MediaAsset, opts: { duration?: number } = {}): Project {
  const main = mainTrack(p);
  const end = clipsOnTrack(p, main.id).reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  if (asset.kind === "audio") {
    return addClip(p, makeAudioClip(asset, end));
  }
  const duration = asset.kind === "image" ? opts.duration ?? 3 : asset.duration;
  const clip = asset.kind === "image" ? makeImageClip(asset, end, duration) : makeVideoClip(asset, end);
  return { ...p, clips: [...p.clips, { ...clip, trackId: main.id }] };
}

export function makeVideoClip(asset: MediaAsset, start: number, from = 0, to = asset.duration): Omit<VideoClip, "trackId"> {
  return {
    id: uid("clp"),
    type: "video",
    assetId: asset.id,
    name: asset.name,
    start,
    duration: Math.max(0.05, to - from),
    trimStart: from,
    speed: 1,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    transform: { ...DEFAULT_TRANSFORM },
    fit: "cover",
    filter: { ...DEFAULT_FILTER },
  };
}

export function makeImageClip(asset: MediaAsset, start: number, duration = 3) {
  return {
    id: uid("clp"),
    type: "image" as const,
    assetId: asset.id,
    name: asset.name,
    start,
    duration,
    transform: { ...DEFAULT_TRANSFORM },
    fit: "cover" as const,
    filter: { ...DEFAULT_FILTER },
  };
}

export function makeAudioClip(asset: MediaAsset, start: number, opts: Partial<AudioClip> = {}): Omit<AudioClip, "trackId"> {
  return {
    id: uid("clp"),
    type: "audio",
    assetId: asset.id,
    name: asset.name,
    start,
    duration: asset.duration,
    trimStart: 0,
    speed: 1,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    ...opts,
  };
}

export function updateClip(p: Project, id: string, patch: Partial<Clip>): Project {
  return { ...p, clips: p.clips.map((c) => (c.id === id ? ({ ...c, ...patch } as Clip) : c)) };
}

/** Closes gaps on the main video track (CapCut "main track magnet"). */
export function compactMain(p: Project): Project {
  const main = mainTrack(p);
  let t = 0;
  const moved = new Map<string, number>();
  for (const c of clipsOnTrack(p, main.id)) {
    moved.set(c.id, t);
    t += c.duration;
  }
  return { ...p, clips: p.clips.map((c) => (moved.has(c.id) ? { ...c, start: moved.get(c.id)! } : c)) };
}

export function removeClips(p: Project, ids: string[], opts: { ripple?: boolean } = {}): Project {
  const main = mainTrack(p);
  const removed = p.clips.filter((c) => ids.includes(c.id));
  let next: Project = { ...p, clips: p.clips.filter((c) => !ids.includes(c.id)) };
  if (opts.ripple ?? removed.some((c) => c.trackId === main.id)) next = compactMain(next);
  return next;
}

/** Splits a clip at timeline time t. Returns [project, leftId, rightId]. */
export function splitClip(p: Project, id: string, t: number): [Project, string | null, string | null] {
  const c = p.clips.find((x) => x.id === id);
  if (!c || t <= c.start + 0.03 || t >= clipEnd(c) - 0.03) return [p, null, null];
  const leftDur = t - c.start;
  const left = { ...c, duration: leftDur } as Clip;
  const right = { ...c, id: uid("clp"), start: t, duration: c.duration - leftDur } as Clip;
  if ("trimStart" in right && "speed" in c) (right as VideoClip).trimStart = c.trimStart + leftDur * c.speed;
  // transitions & in-animations belong to the left part; out-animations to the right part
  if ("transition" in right) delete (right as VideoClip).transition;
  if ("animationIn" in right) delete (right as VideoClip).animationIn;
  if ("animationOut" in left) delete (left as VideoClip).animationOut;
  if ("zoom" in c && c.zoom) {
    (left as VideoClip).zoom = c.zoom.filter((k) => k.t <= leftDur);
    (right as VideoClip).zoom = c.zoom.filter((k) => k.t >= leftDur).map((k) => ({ ...k, t: k.t - leftDur }));
  }
  if (c.type === "audio" || c.type === "video") {
    (left as AudioClip).fadeOut = 0;
    (right as AudioClip).fadeIn = 0;
  }
  return [{ ...p, clips: p.clips.flatMap((x) => (x.id === id ? [left, right] : [x])) }, left.id, right.id];
}

export function splitAt(p: Project, t: number, ids?: string[]): Project {
  const targets = p.clips.filter((c) => c.start < t && clipEnd(c) > t && (!ids || ids.length === 0 || ids.includes(c.id)));
  let next = p;
  for (const c of targets) next = splitClip(next, c.id, t)[0];
  return next;
}

/** Max source duration available for a media clip from its trimStart (Infinity for looped / non-media). */
export function maxSourceDuration(p: Project, c: Clip) {
  if (c.type !== "video" && c.type !== "audio") return Infinity;
  if (c.type === "audio" && c.loop) return Infinity;
  const a = getAsset(p, c.assetId);
  if (!a || !a.duration) return Infinity;
  return (a.duration - c.trimStart) / c.speed;
}

/** Trims a clip edge to timeline time t. */
export function trimClip(p: Project, id: string, edge: "start" | "end", t: number): Project {
  const c = p.clips.find((x) => x.id === id);
  if (!c) return p;
  const MIN = 0.1;
  if (edge === "end") {
    const dur = Math.max(MIN, Math.min(t - c.start, maxSourceDuration(p, c)));
    return updateClip(p, id, { duration: dur });
  }
  const end = clipEnd(c);
  let newStart = Math.min(t, end - MIN);
  newStart = Math.max(0, newStart);
  if (c.type === "video" || c.type === "audio") {
    const delta = newStart - c.start;
    let trimStart = c.trimStart + delta * c.speed;
    if (trimStart < 0) {
      newStart -= trimStart / c.speed;
      trimStart = 0;
    }
    return updateClip(p, id, { start: newStart, duration: end - newStart, trimStart } as Partial<Clip>);
  }
  return updateClip(p, id, { start: newStart, duration: end - newStart });
}

export function setSpeed(p: Project, id: string, speed: number): Project {
  const c = p.clips.find((x) => x.id === id);
  if (!c || (c.type !== "video" && c.type !== "audio")) return p;
  const s = Math.max(0.25, Math.min(4, speed));
  const sourceLen = c.duration * c.speed;
  return updateClip(p, id, { speed: s, duration: sourceLen / s } as Partial<Clip>);
}

export function duplicateClip(p: Project, id: string): Project {
  const c = p.clips.find((x) => x.id === id);
  if (!c) return p;
  const copy = { ...structuredClone(c), id: uid("clp"), start: clipEnd(c) } as Clip;
  return addClip(p, { ...copy, trackId: c.trackId });
}

/** Removes tracks that are empty (except the main video track and one audio track). */
export function pruneTracks(p: Project): Project {
  const used = new Set(p.clips.map((c) => c.trackId));
  let keptAudio = false;
  const tracks = p.tracks.filter((t) => {
    if (t.kind === "video") return true;
    if (used.has(t.id)) {
      if (t.kind === "audio") keptAudio = true;
      return true;
    }
    return false;
  });
  if (!keptAudio && !tracks.some((t) => t.kind === "audio")) {
    const audio = p.tracks.find((t) => t.kind === "audio");
    if (audio) tracks.push(audio);
  }
  return { ...p, tracks };
}

/** Source time inside a media clip for timeline time t. */
export function sourceTimeAt(c: { start: number; trimStart: number; speed: number }, t: number) {
  return c.trimStart + (t - c.start) * c.speed;
}

export function snapPoints(p: Project, exclude: string[] = []) {
  const pts = new Set<number>([0]);
  for (const c of p.clips) {
    if (exclude.includes(c.id)) continue;
    pts.add(c.start);
    pts.add(clipEnd(c));
  }
  return [...pts];
}

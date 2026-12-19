"use client";

/**
 * Preview media engine. Pools <video>/<audio> elements per asset, assigns them to
 * active clips, and pre-seeks the NEXT clip on a spare element so cuts are seamless.
 * The compositor draws from these elements; export uses decoded frames instead.
 */
import type { AudioClip, Clip, Project, VideoClip } from "./types";
import { clipEnd } from "./types";
import { sourceTimeAt } from "./ops";
import { speedAt } from "./speed";
import { cutoutOf } from "./cutout";
import type { Drawable } from "./render";
import { volumeAt } from "./keyframes";
import { blobForAsset } from "./persist";
import { shownUntil } from "./transitions";

type MediaClip = VideoClip | AudioClip;
const LOOKAHEAD = 0.8;

export function fadeGain(c: { start: number; duration: number; fadeIn: number; fadeOut: number }, t: number) {
  const lt = t - c.start;
  let g = 1;
  if (c.fadeIn > 0 && lt < c.fadeIn) g *= Math.max(0, lt / c.fadeIn);
  if (c.fadeOut > 0 && c.duration - lt < c.fadeOut) g *= Math.max(0, (c.duration - lt) / c.fadeOut);
  return g;
}

/** a media element's speed, inside what browsers accept; a speed curve moves it a little every frame */
function setRate(el: HTMLMediaElement, speed: number) {
  const rate = Math.max(0.0625, Math.min(16, speed));
  if (Math.abs(el.playbackRate - rate) > 0.005) el.playbackRate = rate;
}

export class PreviewMedia {
  private pools = new Map<string, HTMLMediaElement[]>();
  private assigned = new Map<string, HTMLMediaElement>();
  private images = new Map<string, HTMLImageElement>();
  /** pictures from another site, re-read as bitmaps the per-pixel stage is allowed to use */
  private bitmaps = new Map<string, ImageBitmap | "pending" | "refused">();
  onFrameReady: (() => void) | null = null;

  private create(kind: "video" | "audio", url: string): HTMLMediaElement {
    const el = document.createElement(kind);
    el.preload = "auto";
    el.src = url;
    if (el instanceof HTMLVideoElement) el.playsInline = true;
    el.addEventListener("seeked", () => this.onFrameReady?.());
    el.addEventListener("loadeddata", () => this.onFrameReady?.());
    return el;
  }

  private take(assetId: string, kind: "video" | "audio", url: string) {
    const pool = this.pools.get(assetId) ?? [];
    this.pools.set(assetId, pool);
    const used = new Set(this.assigned.values());
    let el = pool.find((e) => !used.has(e));
    if (!el) {
      el = this.create(kind, url);
      pool.push(el);
    }
    return el;
  }

  sync(project: Project, t: number, playing: boolean) {
    const mutedTracks = new Set(project.tracks.filter((tr) => tr.muted).map((tr) => tr.id));
    const media = project.clips.filter((c): c is MediaClip => c.type === "video" || c.type === "audio");
    const active = media.filter((c) => c.start <= t && t < clipEnd(c));
    // a clip going out stays on screen (silent) until the transition into the next clip is over
    const tails = media.filter((c): c is VideoClip => c.type === "video" && t >= clipEnd(c) && t < shownUntil(project, c));
    const upcoming = playing ? media.filter((c) => c.start > t && c.start - t < LOOKAHEAD) : [];
    const relevant = new Set([...active, ...tails, ...upcoming].map((c) => c.id));

    for (const [clipId, el] of this.assigned) {
      if (!relevant.has(clipId)) {
        if (!el.paused) el.pause();
        this.assigned.delete(clipId);
      }
    }

    const speechActive = active.some(
      (c) =>
        !c.muted &&
        !mutedTracks.has(c.trackId) &&
        ((c.type === "video" && project.assets.find((a) => a.id === c.assetId)?.hasAudio) || (c.type === "audio" && c.role === "voice")),
    );

    for (const c of [...active, ...tails, ...upcoming]) {
      const asset = project.assets.find((a) => a.id === c.assetId);
      // no address: the file is not on this device yet, and that stretch stays empty
      if (!asset?.url) continue;
      let el = this.assigned.get(c.id);
      if (!el) {
        el = this.take(asset.id, asset.kind === "video" ? "video" : "audio", asset.url);
        this.assigned.set(c.id, el);
      }
      const isActive = c.start <= t && t < clipEnd(c);
      const isTail = !isActive && t >= clipEnd(c);
      let st = isActive || isTail ? sourceTimeAt(c, t) : c.trimStart;
      if (c.type === "audio" && c.loop && asset.duration > 0) st = st % asset.duration;

      if (isTail) {
        // the footage goes on past the cut; when the file has no more, its last frame holds (playing an ended file would jump to its start)
        const last = asset.duration > 0 ? Math.max(0, asset.duration - 0.05) : Infinity;
        el.volume = 0;
        el.muted = true;
        setRate(el, speedAt(c, c.duration));
        if (st >= last || !playing) {
          if (!el.paused) el.pause();
          const hold = Math.min(st, last);
          if (Math.abs(el.currentTime - hold) > 0.03 && !el.seeking) el.currentTime = hold;
        } else if (el.paused) {
          if (Math.abs(el.currentTime - st) > 0.05) el.currentTime = st;
          void el.play().catch(() => {});
        } else if (Math.abs(el.currentTime - st) > 0.3 && !el.seeking) el.currentTime = st;
        continue;
      }

      if (!isActive) {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - st) > 0.05 && !el.seeking) el.currentTime = st;
        el.volume = 0;
        continue;
      }

      let gain = c.muted || mutedTracks.has(c.trackId) ? 0 : volumeAt(c, t - c.start) * fadeGain(c, t);
      if (c.type === "audio" && c.duck && c.role !== "voice" && speechActive) gain *= 0.35;
      el.volume = Math.max(0, Math.min(1, gain));
      el.muted = gain <= 0;
      if (c.type === "audio" && c.loop) el.loop = true;
      setRate(el, speedAt(c, t - c.start));
      // the exporter resamples, so pitch follows speed there; keep the preview sounding the same
      if (el.preservesPitch !== false) el.preservesPitch = false;

      if (playing) {
        if (el.paused) {
          if (Math.abs(el.currentTime - st) > 0.05) el.currentTime = st;
          void el.play().catch(() => {});
        } else if (Math.abs(el.currentTime - st) > 0.3 && !el.seeking) {
          el.currentTime = st;
        }
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - st) > 0.03 && !el.seeking) el.currentTime = st;
      }
    }
  }

  videoFrame(clip: Clip): Drawable | null {
    const el = this.assigned.get(clip.id);
    if (el instanceof HTMLVideoElement && el.readyState >= 2 && el.videoWidth > 0) {
      const d = { src: el, w: el.videoWidth, h: el.videoHeight };
      // while the element is still finding a frame its time says nothing about the picture it holds
      return clip.type === "video" && clip.cutout ? cutoutOf(d, clip.id, el.seeking ? -1 : el.currentTime) : d;
    }
    return null;
  }

  image(project: Project, assetId: string, clip?: { cutout?: boolean }): Drawable | null {
    const d = this.wholeImage(project, assetId);
    return d && clip?.cutout ? cutoutOf(d, `img:${assetId}`, 0) : d;
  }

  private wholeImage(project: Project, assetId: string): Drawable | null {
    let img = this.images.get(assetId);
    if (!img) {
      const a = project.assets.find((x) => x.id === assetId);
      if (!a?.url) return null;
      img = new Image();
      img.onload = () => this.onFrameReady?.();
      img.src = a.url;
      this.images.set(assetId, img);
    }
    const bmp = this.bitmaps.get(assetId);
    if (bmp && typeof bmp !== "string") return { src: bmp, w: bmp.width, h: bmp.height };
    if (!bmp && /^https?:/i.test(img.src) && new URL(img.src).origin !== location.origin) {
      // WebGL refuses a picture loaded from another site without permission; the same fetch the exporter does gets one it may read
      this.bitmaps.set(assetId, "pending");
      void blobForAsset(assetId, img.src)
        .then((b) => createImageBitmap(b))
        .then((b) => {
          this.bitmaps.set(assetId, b);
          this.onFrameReady?.();
        })
        .catch(() => this.bitmaps.set(assetId, "refused"));
    }
    return img.complete && img.naturalWidth ? { src: img, w: img.naturalWidth, h: img.naturalHeight } : null;
  }

  pauseAll() {
    for (const pool of this.pools.values()) for (const el of pool) if (!el.paused) el.pause();
  }

  dispose() {
    this.pauseAll();
    for (const pool of this.pools.values())
      for (const el of pool) {
        el.removeAttribute("src");
        el.load();
      }
    this.pools.clear();
    this.assigned.clear();
    for (const b of this.bitmaps.values()) if (typeof b !== "string") b.close();
    this.bitmaps.clear();
  }
}

/**
 * Short preview of a library sound (used in the side panel). Calling it again with the sound
 * that is playing stops it. Returns whether the sound is now playing; `onStop` runs when it
 * ends, fails to load, or is replaced by another preview.
 */
let previewAudio: HTMLAudioElement | null = null;
let previewStopped: (() => void) | null = null;
export function previewSound(url: string, onStop?: () => void): boolean {
  const was = previewAudio;
  const done = previewStopped;
  previewAudio = null;
  previewStopped = null;
  if (was) {
    was.onended = was.onerror = null;
    was.pause();
    done?.();
    if (was.dataset.url === url) return false;
  }
  const el = new Audio(url);
  el.dataset.url = url;
  el.volume = 0.8;
  const finish = () => {
    if (previewAudio !== el) return;
    previewAudio = null;
    previewStopped = null;
    onStop?.();
  };
  el.onended = el.onerror = finish;
  previewAudio = el;
  previewStopped = onStop ?? null;
  void el.play().catch(finish);
  return true;
}

/** stops whatever preview is playing (the panel closed, or the list changed) */
export function stopPreview() {
  const was = previewAudio;
  const done = previewStopped;
  previewAudio = null;
  previewStopped = null;
  if (!was) return;
  was.onended = was.onerror = null;
  was.pause();
  done?.();
}

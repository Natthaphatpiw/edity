"use client";

import { ALL_FORMATS, BlobSource, Input } from "mediabunny";
import type { MediaAsset, MediaKind } from "./types";
import { uid } from "./ops";
import { blobCache, putBlob } from "./persist";
import type { LibraryItem } from "../library/catalog";

function kindOf(file: File): MediaKind | null {
  if (file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name)) return "video";
  if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name)) return "audio";
  if (file.type.startsWith("image/")) return "image";
  return null;
}

function loadVideoMeta(url: string): Promise<{ duration: number; width: number; height: number; thumbnail?: string }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    v.src = url;
    v.onloadedmetadata = () => {
      const duration = v.duration;
      v.currentTime = Number.isFinite(duration) ? Math.min(0.5, duration / 2) : 0.5;
    };
    v.onseeked = () => {
      let thumbnail: string | undefined;
      try {
        const c = document.createElement("canvas");
        const s = 160 / Math.max(v.videoWidth, v.videoHeight);
        c.width = Math.round(v.videoWidth * s);
        c.height = Math.round(v.videoHeight * s);
        c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
        thumbnail = c.toDataURL("image/jpeg", 0.7);
      } catch {
        /* ignore */
      }
      resolve({ duration: v.duration, width: v.videoWidth, height: v.videoHeight, thumbnail });
    };
    v.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์วิดีโอนี้ได้"));
  });
}

function loadAudioMeta(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const a = document.createElement("audio");
    a.preload = "metadata";
    a.src = url;
    a.onloadedmetadata = () => resolve(a.duration);
    a.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์เสียงนี้ได้"));
  });
}

function loadImageMeta(url: string): Promise<{ width: number; height: number; thumbnail: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const s = 160 / Math.max(img.width, img.height);
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve({ width: img.width, height: img.height, thumbnail: c.toDataURL("image/jpeg", 0.7) });
    };
    img.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปนี้ได้"));
    img.src = url;
  });
}

async function probe(file: Blob): Promise<{ hasAudio: boolean; duration: number | null }> {
  try {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const [track, duration] = await Promise.all([input.getPrimaryAudioTrack(), input.computeDuration().catch(() => null)]);
    return { hasAudio: !!track, duration };
  } catch {
    return { hasAudio: true, duration: null }; // assume audio; analysis will find silence if not
  }
}

/** `keep: false` for a file that is only rendered once: it stays in memory, not in this browser's storage */
export async function importFile(file: File, opts: { keep?: boolean } = {}): Promise<MediaAsset> {
  const kind = kindOf(file);
  if (!kind) throw new Error(`ไม่รองรับไฟล์ ${file.name}`);
  const id = uid("ast");
  blobCache.set(id, file);
  if (opts.keep !== false) void putBlob(id, file);
  return probeFile(file, id);
}

/** what a file is, without keeping it */
export async function probeFile(file: File, id: string): Promise<MediaAsset> {
  const kind = kindOf(file);
  if (!kind) throw new Error(`ไม่รองรับไฟล์ ${file.name}`);
  const url = URL.createObjectURL(file);
  if (kind === "video") {
    const [meta, info] = await Promise.all([loadVideoMeta(url), probe(file)]);
    // browser-recorded WebM often reports Infinity — fall back to the container scan
    const duration = Number.isFinite(meta.duration) && meta.duration > 0 ? meta.duration : (info.duration ?? 0);
    if (!duration) throw new Error(`อ่านความยาวของ ${file.name} ไม่ได้`);
    return { id, kind, name: file.name, url, source: "upload", hasAudio: info.hasAudio, ...meta, duration };
  }
  if (kind === "audio") {
    const duration = await loadAudioMeta(url);
    return { id, kind, name: file.name, url, source: "upload", duration, hasAudio: true };
  }
  const meta = await loadImageMeta(url);
  return { id, kind, name: file.name, url, source: "upload", duration: 0, ...meta };
}

export function libraryAsset(item: LibraryItem): MediaAsset {
  return {
    id: `lib_${item.id}`,
    kind: "audio",
    name: item.label,
    url: item.url,
    duration: item.duration,
    hasAudio: true,
    source: "library",
    libraryId: item.id,
  };
}

/** the small pictures of assets that came back without one (stored projects leave them out), by asset id */
export async function missingPictures(assets: MediaAsset[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const a of assets) {
    if (a.thumbnail || a.source !== "upload" || a.kind === "audio") continue;
    const made = await (a.kind === "video" ? loadVideoMeta(a.url) : loadImageMeta(a.url)).catch(() => null);
    if (made?.thumbnail) out[a.id] = made.thumbnail;
  }
  return out;
}

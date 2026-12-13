"use client";

/**
 * Rendering clips outside the editor: a finished clip with a watermark for a client to check, a
 * 3:4 version, openings for ads. Everything runs in the browser with the editor's own compositor.
 */
import type { ExportResult } from "@/lib/editor/export";
import { importFile } from "@/lib/editor/media";
import { appendToMain, createProject } from "@/lib/editor/ops";
import { blobCache } from "@/lib/editor/persist";
import { ASPECT_SIZES, type AspectRatio, type MediaAsset, type Project } from "@/lib/editor/types";

export interface RenderOptions {
  /** 1 = the full size of the aspect ratio (1080 px wide for 9:16) */
  scale?: number;
  fps?: number;
  quality?: "medium" | "high";
  maxSeconds?: number;
  watermark?: string;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export async function renderProject(project: Project, o: RenderOptions = {}): Promise<ExportResult> {
  // the encoder is a big module: it loads when something is first rendered
  const [{ exportProject }, { FONT_FAMILIES, ensureVideoFonts }] = await Promise.all([import("@/lib/editor/export"), import("@/components/editor/fonts-client")]);
  await ensureVideoFonts();
  const size = ASPECT_SIZES[project.aspectRatio];
  const scale = o.scale ?? 1;
  return exportProject(
    project,
    {
      width: even(size.w * scale),
      height: even(size.h * scale),
      fps: o.fps ?? project.fps,
      quality: o.quality ?? "high",
      ...(o.maxSeconds ? { maxDurationSec: o.maxSeconds } : {}),
      ...(o.watermark ? { watermarkText: o.watermark } : {}),
    },
    FONT_FAMILIES,
    (p) => o.onProgress?.(Math.min(99, Math.round(p * 100))),
    o.signal,
  );
}

/** the frame shape closest to a file's own */
export function nearestAspect(width: number, height: number): AspectRatio {
  if (!width || !height) return "9:16";
  const want = Math.log(width / height);
  const off = ([, s]: [AspectRatio, { w: number; h: number }]) => Math.abs(Math.log(s.w / s.h) - want);
  return (Object.entries(ASPECT_SIZES) as [AspectRatio, { w: number; h: number }][]).sort((a, b) => off(a) - off(b))[0][0];
}

/** a file as media for one render: kept in memory only, and dropped again with `forget` */
export const tempAsset = (file: File): Promise<MediaAsset> => importFile(file, { keep: false });
export function forget(assets: MediaAsset[]) {
  for (const a of assets) {
    blobCache.delete(a.id);
    URL.revokeObjectURL(a.url);
  }
}

/** a project that just plays `asset` from start to end */
export function singleClipProject(asset: MediaAsset, name: string): Project {
  const p: Project = { ...createProject(name), aspectRatio: nearestAspect(asset.width ?? 0, asset.height ?? 0) };
  return appendToMain({ ...p, assets: [asset] }, asset);
}

/** the start of a filmed clip as its own small file: what the free preview works on */
export async function previewFootage(file: File, seconds = 24): Promise<File> {
  const asset = await tempAsset(file);
  try {
    if (asset.kind !== "video") throw new Error("อ่านไฟล์วิดีโอไม่ได้");
    if (asset.duration <= seconds) return file;
    const r = await renderProject(singleClipProject(asset, file.name), { scale: 2 / 3, fps: 30, quality: "medium", maxSeconds: seconds });
    return new File([r.blob], file.name.replace(/\.[^.]+$/, "") + `.${r.ext}`, { type: r.blob.type || "video/mp4" });
  } finally {
    forget([asset]);
  }
}

/** the same clip with a watermark in the picture, small enough to send to a client */
export async function watermarked(file: File, text: string, o: Omit<RenderOptions, "watermark"> = {}): Promise<ExportResult> {
  const asset = await tempAsset(file);
  try {
    const p = singleClipProject(asset, file.name);
    // a clip whose shape is not one of ours is shown whole, never cropped: the client is checking it
    p.clips = p.clips.map((c) => (c.type === "video" ? { ...c, fit: "contain" } : c));
    return await renderProject(p, { scale: 2 / 3, fps: 30, quality: "medium", ...o, watermark: text });
  } finally {
    forget([asset]);
  }
}

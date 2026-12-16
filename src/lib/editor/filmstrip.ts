"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { MediaAsset } from "./types";
import { blobForAsset } from "./persist";

/**
 * Frames for the timeline: one small sheet per video, made once in the background and kept in
 * memory. Clips show the frame that belongs to each moment, the way editors expect; until the
 * sheet is ready (or when the file cannot be read) they show the one thumbnail they already have.
 */
export interface Filmstrip {
  url: string;
  /** frames on the sheet, side by side */
  count: number;
  /** width / height of one frame */
  ratio: number;
  /** seconds of the source file */
  duration: number;
}

const FRAME_H = 96;
const MAX_FRAMES = 48;
/** browsers refuse canvases much wider than this */
const MAX_SHEET_W = 8192;

const done = new Map<string, Filmstrip>();
const asked = new Set<string>();
const listeners = new Set<() => void>();
/** one file at a time, so reading frames never competes with playback more than it must */
let queue: Promise<void> = Promise.resolve();

async function make(asset: MediaAsset): Promise<Filmstrip | null> {
  const input = new Input({ source: new BlobSource(await blobForAsset(asset.id, asset.url)), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return null;
    const duration = Math.max(0.1, asset.duration);
    const ratio = (await track.getDisplayWidth()) / (await track.getDisplayHeight()) || 9 / 16;
    const w = Math.max(16, Math.round(FRAME_H * ratio));
    const count = Math.max(1, Math.min(MAX_FRAMES, Math.floor(MAX_SHEET_W / w), Math.ceil(duration)));
    const sheet = document.createElement("canvas");
    sheet.width = w * count;
    sheet.height = FRAME_H;
    const g = sheet.getContext("2d");
    if (!g) return null;
    const sink = new CanvasSink(track, { width: w, height: FRAME_H, fit: "cover", poolSize: 2 });
    const times = Array.from({ length: count }, (_, i) => Math.min(duration - 0.05, ((i + 0.5) / count) * duration));
    let i = 0;
    for await (const f of sink.canvasesAtTimestamps(times)) {
      if (f) g.drawImage(f.canvas as CanvasImageSource, i * w, 0);
      i++;
    }
    const blob = await new Promise<Blob | null>((ok) => sheet.toBlob(ok, "image/jpeg", 0.72));
    return blob && { url: URL.createObjectURL(blob), count, ratio: w / FRAME_H, duration };
  } finally {
    input.dispose();
  }
}

function ask(asset: MediaAsset) {
  if (asked.has(asset.id)) return;
  asked.add(asset.id);
  queue = queue
    .then(() => make(asset))
    .then((strip) => {
      if (!strip) return;
      done.set(asset.id, strip);
      listeners.forEach((l) => l());
    })
    .catch(() => {});
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useFilmstrip(asset: MediaAsset | undefined): Filmstrip | undefined {
  const video = asset?.kind === "video" ? asset : undefined;
  useEffect(() => {
    if (video) ask(video);
  }, [video]);
  return useSyncExternalStore(
    subscribe,
    () => (video ? done.get(video.id) : undefined),
    () => undefined,
  );
}

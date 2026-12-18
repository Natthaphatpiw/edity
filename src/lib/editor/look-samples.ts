"use client";

import { useEffect, useState } from "react";
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { ImageClip, MediaAsset, VideoClip } from "./types";
import { blobForAsset } from "./persist";
import { sourceTimeAt } from "./ops";
import { FILTER_PRESETS } from "./presets";
import { paintLook } from "./render";

/** sample tiles: wide like the phones' tiles, twice the size they are shown at */
const W = 264,
  H = 230;

/** the clip's picture at timeline time t, or null when the file cannot be read */
async function still(asset: MediaAsset, clip: VideoClip | ImageClip, t: number): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void } | null> {
  const blob = await blobForAsset(asset.id, asset.url);
  if (asset.kind === "image") {
    const b = await createImageBitmap(blob);
    return { src: b, w: b.width, h: b.height, done: () => b.close() };
  }
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return null;
    const at = clip.type === "video" ? sourceTimeAt(clip, Math.min(Math.max(t, clip.start), clip.start + clip.duration - 0.01)) : 0;
    const sink = new CanvasSink(track, { width: W, height: H, fit: "cover", poolSize: 1 });
    const f = (await sink.getCanvas(Math.max(0, at))) ?? (await sink.getCanvas(0));
    return f && { src: f.canvas as CanvasImageSource, w: W, h: H, done: () => {} };
  } finally {
    input.dispose();
  }
}

/**
 * One small picture per preset look, made from the frame under the playhead (or the clip's first frame), the way
 * the phones' looks panel shows them. Remade when the clip changes; empty while it is made or when the file
 * cannot be read, so the tiles fall back to their names.
 */
export function useLookSamples(clip: VideoClip | ImageClip | undefined, asset: MediaAsset | undefined, time: number): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = clip && asset ? `${clip.id}:${asset.id}` : "";
  useEffect(() => {
    if (!clip || !asset) return;
    let gone = false;
    const made: string[] = [];
    (async () => {
      const pic = await still(asset, clip, time).catch(() => null);
      if (!pic || gone) return pic?.done();
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const g = canvas.getContext("2d");
      if (!g) return pic.done();
      const out: Record<string, string> = {};
      for (const [id, look] of Object.entries(FILTER_PRESETS)) {
        g.clearRect(0, 0, W, H);
        paintLook(g, pic.src, pic.w, pic.h, { preset: id, ...look.values }, W / 1080);
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
        if (gone) break;
        if (blob) made.push((out[id] = URL.createObjectURL(blob)));
      }
      pic.done();
      if (!gone) setUrls(out);
    })();
    return () => {
      gone = true;
      made.forEach((u) => URL.revokeObjectURL(u));
      setUrls({});
    };
    // remade for another clip; the time is the one when the panel looked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return urls;
}

"use client";

// Reads a stretch of a video file as small grey frames and measures how the camera jumped between them.
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { MediaAsset, Stabilize } from "./types";
import { blobForAsset } from "./persist";
import { shiftBetween, steadyPath } from "./stabilize";

/** the longest stretch measured in one go (seconds) */
export const STABILIZE_MAX = 180;
const RATE = 30;

/**
 * The steady window for `from`..`to` (source seconds) of a video file, or null when the clip is steady already.
 * Only sideways and up-and-down shake is taken out; a camera that rolls or a picture that wobbles is left as it is.
 */
export async function measureShake(asset: MediaAsset, from: number, to: number, level: number, onProgress: (p: number) => void): Promise<Stabilize | null> {
  if (to - from > STABILIZE_MAX) throw new Error(`กันสั่นได้ครั้งละไม่เกิน ${STABILIZE_MAX / 60} นาที ตัดคลิปให้สั้นลงก่อน`);
  const blob = await blobForAsset(asset.id, asset.url);
  const track = await new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }).getPrimaryVideoTrack();
  if (!track) throw new Error("อ่านภาพจากคลิปนี้ไม่ได้");
  // small frames are enough and quick: 96 across the short side, never more than 192 along the long one
  const k = Math.min(96 / Math.min(track.displayWidth, track.displayHeight), 192 / Math.max(track.displayWidth, track.displayHeight));
  const w = Math.max(16, Math.round(track.displayWidth * k)), h = Math.max(16, Math.round(track.displayHeight * k));
  const sink = new CanvasSink(track, { width: w, height: h, fit: "fill", poolSize: 1 });
  const times: number[] = [], xs: number[] = [], ys: number[] = [];
  let prev: Uint8Array | null = null;
  let x = 0, y = 0;
  for await (const frame of sink.canvases(from, to)) {
    const g = (frame.canvas as OffscreenCanvas).getContext("2d") as OffscreenCanvasRenderingContext2D;
    const px = g.getImageData(0, 0, w, h).data;
    const grey = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < grey.length; i++, j += 4) grey[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    if (prev) {
      // across a cut to another shot the camera has not moved: the new shot starts where the last one stood
      const [dx, dy, same] = shiftBetween(prev, grey, w, h);
      if (same) {
        x += dx / w;
        y += dy / h;
      }
    }
    prev = grey;
    times.push(frame.timestamp);
    xs.push(x);
    ys.push(y);
    onProgress(Math.min(1, (frame.timestamp - from) / Math.max(0.01, to - from)));
  }
  if (times.length < 3) return null;
  const first = times[0], gap = (times[times.length - 1] - first) / (times.length - 1);
  let even = gap > 0;
  for (let i = 1; even && i < times.length; i++) even = Math.abs(times[i] - times[i - 1] - gap) < gap * 0.2;
  if (even) {
    // the usual file: frames one even step apart, so the path keeps one place per frame
    const each = new Array<number>(times.length * 2);
    for (let i = 0; i < times.length; i++) {
      each[i * 2] = xs[i];
      each[i * 2 + 1] = ys[i];
    }
    return steadyPath(each, Math.round(1e4 / gap) / 1e4, first, level);
  }
  // frames at an uneven rate (a phone that drops frames): read the camera's place off at 30 a second
  const count = Math.max(2, Math.floor((times[times.length - 1] - first) * RATE) + 1);
  const positions = new Array<number>(count * 2);
  for (let i = 0, j = 0; i < count; i++) {
    const t = first + i / RATE;
    while (j < times.length - 2 && times[j + 1] < t) j++;
    const span = times[j + 1] - times[j];
    const p = span > 1e-6 ? Math.max(0, Math.min(1, (t - times[j]) / span)) : 0;
    positions[i * 2] = xs[j] + (xs[j + 1] - xs[j]) * p;
    positions[i * 2 + 1] = ys[j] + (ys[j + 1] - ys[j]) * p;
  }
  return steadyPath(positions, RATE, first, level);
}

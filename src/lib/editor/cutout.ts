"use client";

// Keeps the people in a picture and drops what is behind them. The model runs in the browser,
// on the files in /public/vendor/mediapipe; nothing is sent anywhere.
import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import type { Drawable } from "./render";

const BASE = "/vendor/mediapipe";

let segmenter: ImageSegmenter | null = null;
let loading: Promise<boolean> | null = null;
let failed = false;

/** loads the model once; false when this browser cannot run it */
export function loadCutout(): Promise<boolean> {
  if (segmenter) return Promise.resolve(true);
  if (failed) return Promise.resolve(false);
  loading ??= (async () => {
    try {
      const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
      const make = (delegate: "GPU" | "CPU") =>
        ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: `${BASE}/selfie_segmenter.tflite`, delegate },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      segmenter = await make("GPU").catch(() => make("CPU"));
      return true;
    } catch (e) {
      console.warn("cutout model failed to load", e);
      failed = true;
      return false;
    }
  })();
  return loading;
}

export const cutoutFailed = () => failed;

interface Slot {
  out: OffscreenCanvas | HTMLCanvasElement;
  mask: OffscreenCanvas | HTMLCanvasElement;
  stamp: number;
  w: number;
  h: number;
}
const slots = new Map<string, Slot>();

const canvasOf = (w: number, h: number) =>
  typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });

/**
 * The picture with its background made see-through. `key` names who is asking (a clip, a still picture);
 * `stamp` names the frame: the same stamp again gives the last result back without running the model.
 * Pass a negative stamp when the frame cannot be named (a video element that is still seeking).
 * Until the model has loaded the picture comes back whole.
 */
export function cutoutOf(d: Drawable, key: string, stamp: number): Drawable {
  if (!segmenter) {
    void loadCutout();
    return d;
  }
  let slot = slots.get(key);
  if (!slot || slot.w !== d.w || slot.h !== d.h) {
    slot = { out: canvasOf(d.w, d.h), mask: canvasOf(1, 1), stamp: NaN, w: d.w, h: d.h };
    slots.set(key, slot);
    if (slots.size > 12) slots.delete(slots.keys().next().value as string);
  }
  const done = slot;
  if (stamp < 0 || done.stamp !== stamp) {
    try {
      segmenter.segment(d.src as HTMLCanvasElement, (result) => {
        const masks = result.confidenceMasks;
        if (!masks?.length) return;
        // one mask: how sure the model is that a pixel is a person. Two: background first, person second.
        const m = masks[masks.length - 1];
        const conf = m.getAsFloat32Array();
        if (done.mask.width !== m.width || done.mask.height !== m.height) {
          done.mask.width = m.width;
          done.mask.height = m.height;
        }
        const mg = done.mask.getContext("2d") as CanvasRenderingContext2D;
        const img = mg.createImageData(m.width, m.height);
        for (let i = 0, j = 3; i < conf.length; i++, j += 4) {
          // a soft step from "probably not" to "probably", so the outline is neither hard nor hazy
          const p = Math.max(0, Math.min(1, (conf[i] - 0.3) / 0.4));
          img.data[j] = p * p * (3 - 2 * p) * 255;
        }
        mg.putImageData(img, 0, 0);
        const g = done.out.getContext("2d") as CanvasRenderingContext2D;
        g.globalCompositeOperation = "copy";
        g.drawImage(d.src, 0, 0, d.w, d.h);
        g.globalCompositeOperation = "destination-in";
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = "high";
        g.drawImage(done.mask as CanvasImageSource, 0, 0, d.w, d.h);
        g.globalCompositeOperation = "source-over";
        done.stamp = stamp;
      });
    } catch (e) {
      console.warn("cutout failed on a frame", e);
      return d;
    }
  }
  return { src: done.out as CanvasImageSource, w: d.w, h: d.h };
}

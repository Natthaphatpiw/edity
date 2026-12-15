"use client";

/**
 * The image tool, browser side. After the plan is reviewed, every `image` op gets its picture:
 *   AI pictures allowed + imagePrompt → POST /v1/ai/image {mode:"generate"} (Gemini or OpenAI)
 *   otherwise (or if drawing fails)   → POST /v1/ai/image {mode:"search"} (free-to-use pictures)
 * Each picture becomes an image asset (kept in IndexedDB like an upload) with its credit,
 * and the op gets `imageAssetId` so the compiler can place it.
 */
import { api } from "../api/client";
import { putBlob, blobCache } from "../editor/persist";
import { uid } from "../editor/ops";
import type { ImageCredit, MediaAsset } from "../editor/types";
import type { ImageLook, ImageProvider, ImageStudioAspect, ImageStudioStyle, PlanOp } from "./contracts";

export interface ImageOptions {
  /** the creator allowed AI-made pictures (costs per picture) */
  aiImages: boolean;
  provider: ImageProvider;
}

interface ImageResponse {
  image: {
    data: string;
    mimeType: string;
    width?: number;
    height?: number;
    transparent: boolean;
    whiteBackground?: boolean;
    credit: ImageCredit;
    model?: string;
    enhancedPrompt?: string;
  };
}

/** most pictures a single edit may add, and how many of them may be AI-drawn */
export const MAX_IMAGES = 12;
export const MAX_GENERATED = 8;

const b64ToBlob = (b64: string, type: string) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
};

async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}

/** makes near-white pixels connected to the border transparent (pictures drawn on plain white) */
function cutWhite(img: ImageData) {
  const { width: w, height: h, data } = img;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const white = (i: number) => data[i * 4] > 236 && data[i * 4 + 1] > 236 && data[i * 4 + 2] > 236;
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i] || !white(i)) continue;
    seen[i] = 1;
    data[i * 4 + 3] = 0;
    const x = i % w,
      y = (i - x) / w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
}

/** downsizes to at most `max` px and re-encodes as WebP (keeps transparency, ~5x smaller than PNG) */
async function prepare(blob: Blob, opts: { cutout: boolean; max: number }): Promise<{ blob: Blob; width: number; height: number; thumbnail: string }> {
  const bmp = await decode(blob);
  const s = Math.min(1, opts.max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s)),
    h = Math.max(1, Math.round(bmp.height * s));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: opts.cutout })!;
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  if (opts.cutout) {
    const id = g.getImageData(0, 0, w, h);
    cutWhite(id);
    g.putImageData(id, 0, 0);
  }
  const out = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/webp", 0.88));
  const t = document.createElement("canvas");
  const ts = 160 / Math.max(w, h);
  t.width = Math.round(w * ts);
  t.height = Math.round(h * ts);
  t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
  return { blob: out, width: w, height: h, thumbnail: t.toDataURL("image/png") };
}

export type Picture = ImageResponse["image"] & { generated: boolean };

/** one picture from the image tool: drawn by an AI provider, or found in the free libraries */
export async function requestPicture(o: {
  source: "library" | ImageProvider;
  text: string;
  look: ImageLook;
  style?: ImageStudioStyle;
  aspect?: ImageStudioAspect | string;
  enhance?: boolean;
  signal?: AbortSignal;
}): Promise<Picture> {
  const body =
    o.source === "library"
      ? { mode: "search", query: o.text, look: o.look }
      : {
          mode: "generate",
          provider: o.source,
          prompt: o.text,
          look: o.look,
          ...(o.style ? { style: o.style } : {}),
          aspect: o.aspect ?? "1:1",
          enhance: o.enhance ?? true,
        };
  const r = await api<ImageResponse>("/v1/ai/image", { body, signal: o.signal });
  return { ...r.image, generated: o.source !== "library" };
}

/** converts a generated/searched Picture into a ready-to-download or attachable File (with white-cutout cleanup if needed) */
export async function pictureToFile(pic: Picture, name: string): Promise<{ file: File; width: number; height: number; previewUrl: string }> {
  const raw = b64ToBlob(pic.data, pic.mimeType);
  const ready = await prepare(raw, { cutout: !!pic.whiteBackground, max: 1400 });
  const safeName = (name || pic.credit.title || "edity-ai-image").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 48) || "edity-ai-image";
  const file = new File([ready.blob], `${safeName}.webp`, { type: "image/webp" });
  return { file, width: ready.width, height: ready.height, previewUrl: URL.createObjectURL(file) };
}

async function fetchPicture(op: PlanOp, o: ImageOptions & { aspect: string; allowGenerate: boolean; signal?: AbortSignal }) {
  const look = (op.imageLook as ImageLook) || "photo-cutout";
  const query = op.imageQuery?.trim() || op.imagePrompt?.trim()?.split(/[,.]/)[0]?.slice(0, 60);
  const prompt = op.imagePrompt?.trim() || (query ? `${query}, clean aesthetic, no text` : undefined);
  if (o.aiImages && o.allowGenerate && prompt) {
    try {
      return await requestPicture({ source: o.provider, text: prompt, look, signal: o.signal });
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      // a missing key, a busy model or a refused prompt: fall back to a free picture
      if (!query) throw e;
    }
  }
  if (!query) throw new Error("ไม่มีคำค้นภาพ");
  try {
    return await requestPicture({ source: "library", text: query, look, signal: o.signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    // Retry once with a shorter 2-word core query if the descriptive query was too narrow
    const words = query.split(/\s+/).filter((w) => w.length > 2);
    const simpler = words.length > 2 ? `${words[0]} ${words[words.length - 1]}` : words.length === 2 ? words[0] : "";
    if (simpler && simpler.toLowerCase() !== query.toLowerCase()) {
      return await requestPicture({ source: "library", text: simpler, look, signal: o.signal });
    }
    throw e;
  }
}

/** keeps a picture like an uploaded file (IndexedDB) and makes its image asset */
export async function pictureAsset(pic: Picture, name: string): Promise<MediaAsset> {
  const raw = b64ToBlob(pic.data, pic.mimeType);
  const ready = await prepare(raw, { cutout: !!pic.whiteBackground, max: 1024 });
  const id = uid("ast");
  const label = (name || pic.credit.title || "ภาพประกอบ").slice(0, 40);
  const file = new File([ready.blob], `${label.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "image"}.webp`, { type: "image/webp" });
  blobCache.set(id, file);
  void putBlob(id, file);
  return {
    id,
    kind: "image",
    name: label,
    url: URL.createObjectURL(file),
    duration: 0,
    width: ready.width,
    height: ready.height,
    source: "upload",
    thumbnail: ready.thumbnail,
    credit: pic.credit,
  };
}

export interface ImageStepResult {
  ops: PlanOp[];
  assets: MediaAsset[];
  found: number;
  generated: number;
  failed: string[];
}

/** finds or makes every picture; image ops that got nothing are dropped */
export async function fulfillImages(
  ops: PlanOp[],
  o: ImageOptions & { aspect: string; signal?: AbortSignal; onProgress?: (done: number, total: number) => void },
): Promise<ImageStepResult> {
  const wanted = ops.filter((x) => x.tool === "image" && !x.imageAssetId).slice(0, MAX_IMAGES);
  const assets: MediaAsset[] = [];
  const failed: string[] = [];
  let generated = 0,
    done = 0;
  // the same thing asked twice → one picture
  const byKey = new Map<string, Promise<MediaAsset | null>>();
  const keyOf = (op: PlanOp) => `${op.imageLook ?? ""}|${(op.imagePrompt || op.imageQuery || "").toLowerCase().trim()}`;
  let budget = MAX_GENERATED;

  const load = async (op: PlanOp): Promise<MediaAsset | null> => {
    const allowGenerate = budget > 0;
    if (o.aiImages && op.imagePrompt) budget--;
    try {
      const pic = await fetchPicture(op, { ...o, allowGenerate });
      if (pic.generated) generated++;
      const asset = await pictureAsset(pic, op.imageQuery || pic.credit.title);
      assets.push(asset);
      return asset;
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      failed.push(`${op.imageQuery || op.imagePrompt}: ${(e as Error).message}`);
      return null;
    } finally {
      o.onProgress?.(++done, wanted.length);
    }
  };

  // three at a time (image models and the free libraries both rate-limit)
  const queue = [...wanted];
  const results = new Map<PlanOp, MediaAsset | null>();
  await Promise.all(
    Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const op = queue.shift()!;
        const k = keyOf(op);
        if (!byKey.has(k)) byKey.set(k, load(op));
        else o.onProgress?.(++done, wanted.length);
        results.set(op, await byKey.get(k)!);
      }
    }),
  );

  const out: PlanOp[] = [];
  for (const op of ops) {
    if (op.tool !== "image" || op.imageAssetId) {
      out.push(op);
      continue;
    }
    const a = results.get(op);
    if (a) out.push({ ...op, imageAssetId: a.id });
  }
  return { ops: out, assets, found: assets.length - generated, generated, failed };
}

/** pictures from the free libraries need a credit under the post; AI-drawn ones are marked as AI */
export const needsCredit = (c?: ImageCredit) => !!c && c.source !== "gemini" && c.source !== "openai";

/** the credit line a creator can paste under the post */
export function creditLine(c: ImageCredit) {
  if (c.source === "gemini" || c.source === "openai") return `ภาพประกอบสร้างด้วย AI (${c.creator})`;
  const where = c.source === "openverse" ? "ผ่าน Openverse" : "จาก Wikimedia Commons";
  return `“${c.title}” โดย ${c.creator} (${c.license}) ${where}`;
}

/* ---------------- what the creator chose (kept for follow-up requests in the editor) ---------------- */
const OPTIONS_KEY = "edity:image-options";
export function loadImageOptions(): ImageOptions {
  try {
    const v = JSON.parse(localStorage.getItem(OPTIONS_KEY) || "null") as Partial<ImageOptions> | null;
    return { aiImages: !!v?.aiImages, provider: v?.provider === "openai" ? "openai" : "gemini" };
  } catch {
    return { aiImages: false, provider: "gemini" };
  }
}
export function saveImageOptions(o: ImageOptions) {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(o));
  } catch {
    /* private mode */
  }
}

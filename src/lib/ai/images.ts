"use client";

/**
 * Pictures, browser side: drawing one with Gemini or OpenAI, changing a picture the creator already
 * has, or finding a free-to-use one, then turning the result into a file or an editor asset.
 * The auto-edit no longer fetches pictures on its own: the creator brings them (uploads, or the
 * image studio) and says per file what each is for.
 */
import { askDirect, type Journal } from "../api/ai";
import { api } from "../api/client";
import { putBlob, blobCache } from "../editor/persist";
import { uid } from "../editor/ops";
import type { ImageCredit, MediaAsset } from "../editor/types";
import type { ImageLook, ImageProvider, ImageStudioAspect, ImageStudioStyle } from "./contracts";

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

/** a picture ready to send for changing: at most 1280 px on its long side, as WebP in base64 */
async function sourceImage(blob: Blob): Promise<{ data: string; mimeType: string }> {
  const ready = await prepare(blob, { cutout: false, max: 1280 });
  const bytes = new Uint8Array(await ready.blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { data: btoa(bin), mimeType: "image/webp" };
}

/** a file read as the studio's own picture (an upload brought in to be changed) */
export async function fileToStudioFile(file: Blob, name: string): Promise<{ file: File; width: number; height: number }> {
  const ready = await prepare(file, { cutout: false, max: 1400 });
  const safeName = name.replace(/\.[a-z0-9]+$/i, "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 48) || "edity-photo";
  return { file: new File([ready.blob], `${safeName}.webp`, { type: "image/webp" }), width: ready.width, height: ready.height };
}

/** what the server is asked, as it is written down with the request (held-tools.ts) */
export type PictureBody = { mode: "search" | "generate" } & Record<string, unknown>;

/** one picture from the image tool: to be drawn by an AI provider, or found in the free libraries */
export async function pictureBody(o: {
  source: "library" | ImageProvider;
  text: string;
  look: ImageLook;
  style?: ImageStudioStyle;
  aspect?: ImageStudioAspect | string;
  enhance?: boolean;
  /** a picture to change instead of drawing a new one (AI providers only) */
  edit?: Blob;
}): Promise<PictureBody> {
  if (o.source === "library") return { mode: "search", query: o.text, look: o.look };
  return {
    mode: "generate",
    provider: o.source,
    prompt: o.text,
    look: o.look,
    ...(o.style ? { style: o.style } : {}),
    aspect: o.aspect ?? "1:1",
    // the art director rewrites the prompt only when asked: the editor tab sends the creator's words as typed
    enhance: o.enhance ?? false,
    ...(o.edit ? { source: await sourceImage(o.edit) } : {}),
  };
}

/** asks for it. A drawing is done and charged once within its request (`log`), also after the page was closed */
export async function requestPicture(body: PictureBody, o: { signal?: AbortSignal; log?: Journal } = {}): Promise<Picture> {
  const generated = body.mode === "generate";
  const r = generated ? await askDirect<ImageResponse>("/v1/ai/image", body, "image", o.log ?? null, o.signal) : await api<ImageResponse>("/v1/ai/image", { body, signal: o.signal });
  return { ...r.image, generated };
}

/** converts a generated/searched Picture into a ready-to-download or attachable File (with white-cutout cleanup if needed) */
export async function pictureToFile(pic: Picture, name: string): Promise<{ file: File; width: number; height: number }> {
  const raw = b64ToBlob(pic.data, pic.mimeType);
  const ready = await prepare(raw, { cutout: !!pic.whiteBackground, max: 1400 });
  const safeName = (name || pic.credit.title || "edity-ai-image").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 48) || "edity-ai-image";
  const file = new File([ready.blob], `${safeName}.webp`, { type: "image/webp" });
  return { file, width: ready.width, height: ready.height };
}

/** keeps a picture like an uploaded file (IndexedDB) and makes its image asset */
export async function pictureAsset(pic: Picture, name: string, id = uid("ast")): Promise<MediaAsset> {
  const raw = b64ToBlob(pic.data, pic.mimeType);
  const ready = await prepare(raw, { cutout: !!pic.whiteBackground, max: 1024 });
  const label = (name || pic.credit.title || "ภาพประกอบ").slice(0, 40);
  const file = new File([ready.blob], `${label.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "image"}.webp`, { type: "image/webp" });
  blobCache.set(id, file);
  await putBlob(id, file);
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

/** pictures from the free libraries need a credit under the post; AI-drawn ones are marked as AI */
export const needsCredit = (c?: ImageCredit) => !!c && c.source !== "gemini" && c.source !== "openai";

/** the credit line a creator can paste under the post */
export function creditLine(c: ImageCredit) {
  if (c.source === "gemini" || c.source === "openai") return `ภาพประกอบสร้างด้วย AI (${c.creator})`;
  const where = c.source === "openverse" ? "ผ่าน Openverse" : "จาก Wikimedia Commons";
  return `“${c.title}” โดย ${c.creator} (${c.license}) ${where}`;
}

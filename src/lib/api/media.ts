"use client";

/**
 * Pictures and videos a creator or employer publishes: profile pictures, covers, portfolio
 * thumbnails, and clips for the video library. Files go straight from the browser to Vercel Blob
 * (see blob-upload.ts); the API only hands out a short-lived token and checks who may upload what.
 */
import { ApiError } from "./client";
import { blobFileName, uploadStatus, uploadToBlob } from "./blob-upload";

const NOT_READY = "ที่เก็บไฟล์ยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่";

/** a browser-side copy no larger than `max` px on its long side (JPEG), so phone photos upload fast */
async function shrink(file: File, max: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("ใช้ได้เฉพาะไฟล์ JPG PNG หรือ WebP");
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("เปิดรูปนี้ไม่ได้ ลองไฟล์อื่น");
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size <= 900_000) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("ย่อรูปไม่สำเร็จ"))), "image/jpeg", 0.86));
}

/** uploads a picture under the account's own folder; resolves to the URL to save in a profile */
export async function uploadPicture(file: File, userId: string, max = 1600): Promise<string> {
  const status = await uploadStatus();
  if (!status?.ready) throw new Error(NOT_READY);
  const body = await shrink(file, max);
  const name = blobFileName(body === file ? file.name : file.name.replace(/\.\w+$/, ".jpg"), "picture.jpg");
  return uploadToBlob(`${status.prefix}/images/${userId}/${name}`, body, { status, clientPayload: { kind: "image" }, contentType: body.type || "image/jpeg" });
}

export type VideoFacts = { duration: number; width: number; height: number; poster: Blob | null };

/** length, size and a poster frame of a video file, read in the browser */
export function readVideo(file: Blob): Promise<VideoFacts> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (poster: Blob | null) => {
      if (done) return;
      done = true;
      const facts = { duration: Number.isFinite(v.duration) ? v.duration : 0, width: v.videoWidth, height: v.videoHeight, poster };
      URL.revokeObjectURL(url);
      resolve(facts);
    };
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => {
      // a frame a moment in: the very first one is often black
      v.currentTime = Math.min(1, (v.duration || 2) / 4);
    };
    v.onseeked = () => {
      try {
        const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight, 1));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(v.videoWidth * k));
        c.height = Math.max(1, Math.round(v.videoHeight * k));
        c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => finish(b), "image/jpeg", 0.82);
      } catch {
        finish(null);
      }
    };
    v.onerror = () => finish(null);
    // a file the browser cannot decode still uploads; it just has no poster
    setTimeout(() => finish(null), 8000);
    v.src = url;
  });
}

/** what the video library takes */
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

/**
 * Uploads a clip to the account's video library folder (the API refuses when the plan's space is
 * used up) and its poster. Resolves to what POST /v1/hub/videos needs.
 */
export async function uploadVideo(
  file: Blob,
  name: string,
  userId: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<{ url: string; thumb?: string; duration: number; width: number; height: number }> {
  const status = await uploadStatus();
  if (!status?.ready) throw new Error(NOT_READY);
  const facts = await readVideo(file);
  let url: string;
  try {
    url = await uploadToBlob(`${status.prefix}/videos/${userId}/${blobFileName(name, "clip.mp4")}`, file, {
      status,
      clientPayload: { kind: "video" },
      contentType: file.type || "video/mp4",
      onProgress,
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError" || e instanceof ApiError) throw e;
    // the Blob SDK wraps the API's refusal (not Pro, storage full, file too large) in its own error
    const m = (e as Error).message || "";
    throw new Error(/Pro|พื้นที่/.test(m) ? m.replace(/^.*?:\s*/, "") : "อัปโหลดคลิปไม่สำเร็จ ตรวจว่าไฟล์เป็น MP4 MOV หรือ WebM และไม่ใหญ่เกินแพ็กเกจ");
  }
  let thumb: string | undefined;
  if (facts.poster) {
    thumb = await uploadToBlob(`${status.prefix}/images/${userId}/${blobFileName(name.replace(/\.\w+$/, ""), "poster")}.jpg`, facts.poster, {
      status,
      clientPayload: { kind: "image" },
      contentType: "image/jpeg",
    }).catch(() => undefined);
  }
  return { url, thumb, duration: facts.duration, width: facts.width, height: facts.height };
}

/** uploads a transfer slip or a tax paper (PDF or picture) to the account's private folder */
export async function uploadDocument(file: File, userId: string): Promise<string> {
  const status = await uploadStatus();
  if (!status?.ready) throw new Error(NOT_READY);
  if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)) throw new Error("ใช้ได้เฉพาะไฟล์ PDF, JPG, PNG หรือ WebP");
  if (file.size > 10 * 1024 * 1024) throw new Error("ไฟล์ต้องไม่เกิน 10 MB");
  try {
    return await uploadToBlob(`${status.prefix}/docs/${userId}/${blobFileName(file.name, "document")}`, file, { status, clientPayload: { kind: "doc" }, contentType: file.type });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new Error("อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง");
  }
}

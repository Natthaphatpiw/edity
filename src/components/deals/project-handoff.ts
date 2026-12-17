"use client";

/**
 * Handing an Edity project over with an order. The creator's footage lives only in their browser,
 * so every file the project uses goes up to the order's folder first and the project then points
 * at those files. On the brand's side the files come down again before the editor opens.
 */
import { blobFileName, uploadStatus, uploadToBlob } from "@/lib/api/blob-upload";
import { clipProject, openProject } from "@/lib/clips/library";
import { blobCache, blobForAsset, loadProject, putBlob, reviveProject } from "@/lib/editor/persist";
import type { MediaAsset, Project } from "@/lib/editor/types";

const EXT: Record<MediaAsset["kind"], string> = { video: "mp4", audio: "mp3", image: "jpg" };
const MIME: Record<MediaAsset["kind"], string> = { video: "video/mp4", audio: "audio/mpeg", image: "image/jpeg" };

/** the project of a library clip, with its footage on this device */
export async function projectOfClip(id: string): Promise<Project> {
  const p = await clipProject(id);
  if (!p) throw new Error("ฟุตเทจต้นฉบับของคลิปนี้ไม่ได้อยู่ในเบราว์เซอร์นี้ เปิดหน้านี้ในเครื่องที่ใช้ตัดคลิปแล้วลองใหม่");
  return p;
}

/** the project that is open in the editor on this device, if it has anything in it */
export async function editorProject(): Promise<Project | null> {
  const p = await loadProject();
  return p?.clips.length ? p : null;
}

/** uploads what the project uses and returns the project as the order stores it */
export async function packProject(p: Project, orderId: string, o: { onProgress: (pct: number) => void; signal?: AbortSignal }): Promise<Record<string, unknown>> {
  const status = await uploadStatus();
  if (!status?.ready) throw new Error("ที่เก็บไฟล์ยังไม่พร้อม ลองใหม่ในอีกสักครู่");
  const { assets, ...rest } = p;
  const uses = JSON.stringify(rest);
  // files left in the media bin but on no layer stay with the creator
  const used = assets.filter((a) => uses.includes(a.id));
  const files = await Promise.all(used.map(async (a) => ({ a, blob: a.source === "upload" ? await blobForAsset(a.id, a.url) : null })));
  const big = files.find((f) => f.blob && f.blob.size > status.maxBytes);
  if (big) throw new Error(`ไฟล์ ${big.a.name} ใหญ่เกิน ${Math.round(status.maxBytes / 1024 / 1024)} MB ตัดให้สั้นลงแล้วลองใหม่`);
  const total = files.reduce((s, f) => s + (f.blob?.size ?? 0), 0) || 1;
  let sent = 0;
  const out: MediaAsset[] = [];
  for (const { a, blob } of files) {
    // left out of the stored JSON: the preview picture and the AI's own copy of the file
    const keep: MediaAsset = { ...a, thumbnail: undefined, gemini: undefined };
    if (!blob) {
      out.push(keep);
      continue;
    }
    const name = /\.[a-z0-9]{2,5}$/i.test(a.name) ? a.name : `${a.name}.${EXT[a.kind]}`;
    const url = await uploadToBlob(`${status.prefix}/orders/${orderId}/${blobFileName(name, a.kind)}`, blob, {
      status,
      clientPayload: { orderId },
      contentType: blob.type || MIME[a.kind],
      signal: o.signal,
      onProgress: (pct) => o.onProgress(((sent + (blob.size * pct) / 100) / total) * 100),
    });
    sent += blob.size;
    out.push({ ...keep, url });
  }
  o.onProgress(100);
  return { ...rest, assets: out } as unknown as Record<string, unknown>;
}

/** brings a handed-over project's files to this device and puts it in the editor */
export async function openHandedProject(raw: Record<string, unknown>, o: { onProgress: (pct: number) => void }): Promise<void> {
  const p = raw as unknown as Project;
  const files = p.assets.filter((a) => a.source === "upload");
  let done = 0;
  for (const a of files) {
    if (!blobCache.has(a.id)) {
      const r = await fetch(a.url).catch(() => null);
      if (!r?.ok) throw new Error(`โหลดไฟล์ ${a.name} ไม่สำเร็จ โหลดหน้านี้ใหม่แล้วลองอีกครั้ง`);
      const blob = await r.blob();
      blobCache.set(a.id, blob);
      await putBlob(a.id, blob);
    }
    done++;
    o.onProgress((done / files.length) * 100);
  }
  const { project, missing } = await reviveProject(p);
  if (missing) throw new Error("ไฟล์บางส่วนของโปรเจกต์นี้โหลดไม่ครบ ลองอีกครั้ง");
  await openProject(project);
}

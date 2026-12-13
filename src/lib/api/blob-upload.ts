"use client";

/**
 * Browser → Vercel Blob uploads. The backend's /v1/uploads route only hands out a short-lived
 * token; the file goes straight to Blob, so Vercel's 4.5 MB request limit on the API does not
 * apply. Used for draft clips attached to orders and for clips the AI should watch.
 */
import { api, API_URL, getToken } from "./client";

/** `access` is the Blob store's mode (fixed when the store was created); uploads must match it */
export type UploadStatus = { ready: boolean; access?: "public" | "private" | null; maxBytes: number; prefix: string };

/** a file this app stored: a Blob URL, or the API's link to a file in a private store */
export function isStoredFile(url: string): boolean {
  return /^https:\/\/[a-z0-9-]+\.(public|private)\.blob\.vercel-storage\.com\//i.test(url) || url.startsWith(`${API_URL}/v1/files/`);
}

/** ASCII-safe file name for a Blob path; keeps the extension so players know the type */
export function blobFileName(name: string, fallback: string): string {
  const ext = (/\.[a-z0-9]{2,5}$/i.exec(name)?.[0] ?? "").toLowerCase();
  const base = name
    .slice(0, name.length - ext.length)
    .replace(/[^\w-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || fallback}${ext}`;
}

/**
 * Uploads `file` to `pathname` in the Blob store and resolves to its blob URL. On a private store
 * that URL does not open in a browser; the API hands out viewable links where it shows the file.
 */
export async function uploadToBlob(
  pathname: string,
  file: Blob,
  opts: { status: UploadStatus; clientPayload: object; contentType?: string; signal?: AbortSignal; onProgress?: (pct: number) => void },
): Promise<string> {
  const { upload } = await import("@vercel/blob/client");
  const token = getToken();
  const { onProgress } = opts;
  // the SDK reports progress on a timer, so its last report can come after the upload has resolved:
  // passing it on would put a finished upload's bar back on screen
  let open = true;
  const blob = await upload(pathname, file, {
    access: opts.status.access ?? "public",
    contentType: opts.contentType,
    handleUploadUrl: `${API_URL}/v1/uploads`,
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
    clientPayload: JSON.stringify(opts.clientPayload),
    multipart: file.size > 50 * 1024 * 1024,
    abortSignal: opts.signal,
    onUploadProgress: onProgress ? (p) => open && onProgress(Math.round(p.percentage)) : undefined,
  }).finally(() => {
    open = false;
  });
  return blob.url;
}

let status: Promise<UploadStatus | null> | null = null;
/** GET /v1/uploads/status once per page load; a failed ask is retried on the next call */
export function uploadStatus(): Promise<UploadStatus | null> {
  status ??= api<UploadStatus>("/v1/uploads/status").catch(() => {
    status = null;
    return null;
  });
  return status;
}

"use client";

/**
 * Sending files. The API says where a file goes and checks who may store what; the bytes travel straight
 * from the browser to the store, so no request limit of the API applies. Up to 16 MB goes in one request. A
 * larger file goes in parts, and after a lost line only the parts that are missing are sent again.
 */
import { api, ApiError, API_URL } from "./client";
import type { UploadFinish, UploadPart, UploadPut, UploadStatus, UploadTarget } from "./types";

type Send = {
  /** what the file is for: the API decides by it where the file goes, its type and its limit */
  as: { kind: "ai" | "image" | "video" | "preview" | "project" | "doc" } | { orderId: string };
  name: string;
  contentType: string;
  /** refused when another account has signed in since (another tab) */
  account?: string;
  signal?: AbortSignal;
  onProgress?: (pct: number) => void;
};

const AT_ONCE = 4;
/** a PUT that sends nothing for this long is dropped and tried again. Once all of it has left, the answer may take longer: part of it can still be in the line */
const QUIET = 60_000;
const ANSWER = 180_000;
const ROUNDS = 3;

const aborted = () => new DOMException("ยกเลิกแล้ว", "AbortError");
const lost = () => new ApiError(0, "ส่งไฟล์ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => (clearTimeout(t), reject(aborted()));
    const t = setTimeout(() => (signal?.removeEventListener("abort", stop), resolve()), ms);
    signal?.addEventListener("abort", stop, { once: true });
  });

/** one PUT (fetch does not report how much has gone up). Resolves to the status, 0 when the line dropped */
function put(to: UploadPut, body: Blob, onSent: (bytes: number) => void, signal?: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const x = new XMLHttpRequest();
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const listen = (ms: number) => {
      clearTimeout(quiet);
      quiet = setTimeout(() => (done(0), x.abort()), ms);
    };
    const stop = () => x.abort();
    const done = (status: number) => (clearTimeout(quiet), signal?.removeEventListener("abort", stop), resolve(status));
    x.open("PUT", to.url);
    for (const [k, v] of Object.entries(to.headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => (listen(QUIET), onSent(e.loaded));
    x.upload.onload = () => listen(ANSWER);
    x.onload = () => done(x.status);
    x.onerror = () => done(0);
    x.onabort = () => (clearTimeout(quiet), reject(aborted()));
    signal?.addEventListener("abort", stop, { once: true });
    listen(QUIET);
    x.send(body);
  });
}

/** tries again while that can help. `false`: the link is too old (they last an hour) */
async function send(to: UploadPut, body: Blob, onSent: (bytes: number) => void, signal?: AbortSignal): Promise<boolean> {
  for (let tries = 1; ; tries++) {
    const status = await put(to, body, onSent, signal);
    // 412: it is there already, an earlier try arrived and only its answer was lost
    if ((status >= 200 && status < 300) || status === 412) return true;
    onSent(0);
    if (status === 403) return false;
    if (tries === 5 || (status && status < 500 && status !== 408 && status !== 429)) throw lost();
    await pause(1000 * 2 ** (tries - 1), signal);
  }
}

/** stores `file` and resolves to its address. Every failure is an ApiError with words for the person, or an AbortError */
export async function uploadFile(file: Blob, o: Send): Promise<string> {
  const { signal } = o;
  const headers = o.account ? { "x-edity-account": o.account } : undefined;
  const ask = () => api<UploadTarget>("/v1/uploads", { body: { ...o.as, name: o.name, contentType: o.contentType, size: file.size }, headers, signal });
  const sent = new Map<number, number>();
  const report = (n: number) => (bytes: number) => {
    sent.set(n, bytes);
    o.onProgress?.(Math.min(100, Math.round(([...sent.values()].reduce((a, b) => a + b, 0) / file.size) * 100)));
  };

  let to = await ask();
  if (to.put) {
    for (let round = 1; !(await send(to.put!, file, report(0), signal)); round++) {
      if (round === ROUNDS) throw lost();
      to = await ask();
    }
    return to.url;
  }

  const { ticket, partSize, left } = to.parts!;
  for (let todo = left, round = 1; todo.length; round++) {
    if (round > ROUNDS) throw lost();
    const queue = [...todo];
    // one part that cannot be sent stops the others too
    const stop = new AbortController();
    const giveUp = () => stop.abort();
    signal?.addEventListener("abort", giveUp, { once: true });
    const worker = async () => {
      for (let p: UploadPart | undefined; (p = queue.shift()); ) {
        // a link that is too old leaves its part for the next round, which has fresh ones
        await send({ url: p.url, headers: {} }, file.slice((p.n - 1) * partSize, p.n * partSize), report(p.n), stop.signal);
      }
    };
    try {
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
    } catch (e) {
      stop.abort();
      throw signal?.aborted ? aborted() : e;
    } finally {
      signal?.removeEventListener("abort", giveUp);
    }
    todo = (await api<UploadFinish>("/v1/uploads/finish", { body: { ticket }, headers, signal })).left;
  }
  return to.url;
}

/** a file this app stored, not a link to another site */
export const isStoredFile = (url: string) => url.startsWith(`${API_URL}/v1/files/`);

let status: Promise<UploadStatus | null> | null = null;
/** GET /v1/uploads/status once per page load; a failed ask is retried on the next call */
export function uploadStatus(): Promise<UploadStatus | null> {
  status ??= api<UploadStatus>("/v1/uploads/status").catch(() => {
    status = null;
    return null;
  });
  return status;
}

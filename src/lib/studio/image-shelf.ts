"use client";

/**
 * The pictures made in the image studio, kept on this device so a refresh or a closed tab does not
 * lose what the creator paid for. Each row holds the file itself and what made it; rows belong to
 * the account that made them, so a shared computer does not show one person's pictures to another.
 * Best effort: when the browser refuses (private mode, no space) the studio still works for the visit.
 */
import type { ImageProvider, ImageStudioAspect, ImageStudioStyle } from "@/lib/ai/contracts";

const DB = "edity-images";
const STORE = "shelf";
/** the newest pictures kept per account; older ones drop off */
export const SHELF_LIMIT = 40;

export interface ShelfImage {
  id: string;
  owner: string;
  file: File;
  prompt: string;
  /** the words sent to the model when the art director rewrote them */
  enhancedPrompt?: string;
  style: ImageStudioStyle;
  aspect: ImageStudioAspect;
  /** "upload" for the creator's own photo brought in to be changed */
  provider: ImageProvider | "upload";
  transparent: boolean;
  width: number;
  height: number;
  createdAt: number;
  /** the picture this one was changed from */
  editedFrom?: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore(STORE, { keyPath: "id" });
      s.createIndex("owner", "owner");
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = work(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

const usable = () => typeof indexedDB !== "undefined";

/** this account's pictures, newest first */
export async function loadShelf(owner: string): Promise<ShelfImage[]> {
  if (!usable() || !owner) return [];
  try {
    const rows = await run<ShelfImage[]>("readonly", (s) => s.index("owner").getAll(owner));
    return rows.filter((r) => r.file instanceof Blob).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/** keeps a picture; resolves false when the browser would not store it */
export async function putShelf(img: ShelfImage): Promise<boolean> {
  if (!usable() || !img.owner) return false;
  try {
    await run("readwrite", (s) => s.put(img));
    const all = await loadShelf(img.owner);
    for (const old of all.slice(SHELF_LIMIT)) await run("readwrite", (s) => s.delete(old.id));
    return true;
  } catch {
    return false;
  }
}

export async function dropShelf(id: string): Promise<void> {
  if (!usable()) return;
  await run("readwrite", (s) => s.delete(id)).catch(() => undefined);
}

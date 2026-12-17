"use client";

/**
 * Local persistence: project JSON in localStorage, uploaded media blobs in IndexedDB,
 * so a refresh does not lose the user's work.
 */
import type { Project } from "./types";

const DB = "edity-media";
const STORE = "blobs";
const PROJECT_KEY = "edity:project:v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putBlob(id: string, blob: Blob) {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn("IndexedDB put failed", e);
  }
}

export async function getBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/** In-memory map assetId -> Blob for the current session (needed for export & AI upload). */
export const blobCache = new Map<string, Blob>();

export async function blobForAsset(id: string, url: string): Promise<Blob> {
  const cached = blobCache.get(id);
  if (cached) return cached;
  const fromDb = await getBlob(id);
  if (fromDb) {
    blobCache.set(id, fromDb);
    return fromDb;
  }
  const res = await fetch(url);
  const b = await res.blob();
  blobCache.set(id, b);
  return b;
}

// Keep old drafts readable. When localStorage fills up, commit the large value
// to IndexedDB first, then swap a small pointer. A failed write keeps the old draft.
const pointer = "edity-idb:";
let generation = 0;
let pending: Promise<boolean> = Promise.resolve(true);

async function draftRecord(key: string, value?: string | null): Promise<string | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, value === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore(STORE);
      // Composite keys are disjoint from the string keys used for media blobs.
      const id = ["draft", key];
      const req = value === undefined ? store.get(id) : value === null ? store.delete(id) : store.put(value, id);
      tx.oncomplete = () => resolve(typeof req.result === "string" ? req.result : null);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function discard(key: string | null) {
  if (key?.startsWith(pointer)) void draftRecord(key, null).catch(() => {});
}

async function storeDraft(p: Project, version: number): Promise<boolean> {
  let next: string | null = null;
  try {
    const raw = JSON.stringify(p);
    const before = localStorage.getItem(PROJECT_KEY);
    try {
      localStorage.setItem(PROJECT_KEY, raw);
    } catch {
      next = pointer + crypto.randomUUID();
      await draftRecord(next, raw);
      if (generation !== version || localStorage.getItem(PROJECT_KEY) !== before) {
        discard(next);
        return false;
      }
      localStorage.setItem(PROJECT_KEY, next);
    }
    discard(before);
    return true;
  } catch {
    discard(next);
    return false;
  }
}

export function saveProject(p: Project) {
  pending = storeDraft(p, ++generation);
  return pending;
}

/**
 * Gives a stored project its files back: uploaded media is read from this browser's storage.
 * `missing` counts the files that are not here (another device, or storage was cleared); clips
 * that used them are left out.
 */
export async function reviveProject(p: Project): Promise<{ project: Project; missing: number }> {
  const assets = [];
  let missing = 0;
  for (const a of p.assets) {
    if (a.source === "upload") {
      const blob = blobCache.get(a.id) ?? (await getBlob(a.id));
      if (!blob) {
        missing++;
        continue;
      }
      blobCache.set(a.id, blob);
      assets.push({ ...a, url: URL.createObjectURL(blob) });
    } else assets.push(a);
  }
  const ids = new Set(assets.map((a) => a.id));
  return { project: { ...p, assets, clips: p.clips.filter((c) => !("assetId" in c) || ids.has(c.assetId)) }, missing };
}

/** Loads the saved project and re-creates object URLs for uploaded media. */
export async function loadProject(): Promise<Project | null> {
  let raw: string | null = null;
  try {
    await pending;
    raw = localStorage.getItem(PROJECT_KEY);
    if (raw?.startsWith(pointer)) raw = await draftRecord(raw);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    return (await reviveProject(JSON.parse(raw) as Project)).project;
  } catch {
    return null;
  }
}

export function clearSavedProject() {
  try {
    generation++;
    const previous = localStorage.getItem(PROJECT_KEY);
    localStorage.removeItem(PROJECT_KEY);
    discard(previous);
  } catch {
    /* ignore */
  }
}

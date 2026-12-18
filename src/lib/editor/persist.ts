"use client";

/**
 * Local persistence: project JSON in localStorage, uploaded media blobs in IndexedDB,
 * so a refresh does not lose the user's work.
 */
import type { Project } from "./types";

const STORE = "blobs";

// Keep legacy unowned records intact. A new visitor must never claim them by logging in.
function storage(owner: string | null) {
  const key = owner ? "user:" + encodeURIComponent(owner) : "guest";
  return { key, db: "edity-media:v2:" + key, project: "edity:project:v2:" + key,
    /** what the draft was made from: "<project id> <mark of its row in the list>" (./projects.ts) */
    from: "edity:project:v2:" + key + ":from",
    generation: 0, pending: Promise.resolve(true) };
}
let active = storage(null);
export const currentDraft = () => active;

export function selectDraftOwner(owner: string | null) {
  const next = storage(owner);
  if (next.key === active.key) return;
  active = next;
  blobCache = new Map<string, Blob>();
}

function openDb(scope = active): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(scope.db, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putBlob(id: string, blob: Blob, scope = active) {
  try {
    const db = await openDb(scope);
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

export async function getBlob(id: string, scope = active): Promise<Blob | null> {
  try {
    const db = await openDb(scope);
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
export let blobCache = new Map<string, Blob>();

export async function blobForAsset(id: string, url: string): Promise<Blob> {
  const cache = blobCache;
  const cached = cache.get(id);
  if (cached) return cached;
  const fromDb = await getBlob(id);
  if (fromDb) {
    cache.set(id, fromDb);
    return fromDb;
  }
  // an upload of another device that has not come here (an empty address would read this very page)
  if (!url) throw new Error("ไฟล์ของคลิปนี้ยังไม่อยู่ในเครื่องนี้ เลือกไฟล์หรือรอให้โหลดเสร็จก่อน");
  const res = await fetch(url);
  // a page that says "not found" is not the file
  if (!res.ok) throw new Error(`file ${id}: ${res.status}`);
  const b = await res.blob();
  cache.set(id, b);
  return b;
}

// Keep old drafts readable. When localStorage fills up, commit the large value
// to IndexedDB first, then swap a small pointer. A failed write keeps the old draft.
const pointer = "edity-idb:";
async function draftRecord(scope: typeof active, key: string, value?: string | null): Promise<string | null> {
  const db = await openDb(scope);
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

/** what else is kept per account next to its drafts: "run" = an AI edit under way, "run-files" = the files it was given, "tool" = a request to one of the smaller AI tools, "made" = what those tools answered (lib/ai/held-tools.ts), "project" and "timeline" = the projects of this device (./projects.ts), "gone" = projects deleted here that the account has not answered about yet */
type RowKind = "run" | "run-files" | "tool" | "made" | "project" | "timeline" | "gone";
export type DraftScope = typeof active;
async function rows<T>(scope: DraftScope, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb(scope);
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export const putRow = (scope: DraftScope, kind: RowKind, id: string, value: unknown) => rows(scope, "readwrite", (s) => s.put(value, [kind, id]));
export const getRow = <T,>(scope: DraftScope, kind: RowKind, id: string) => rows<T | undefined>(scope, "readonly", (s) => s.get([kind, id]));
export const dropRow = (scope: DraftScope, kind: RowKind, id: string) => rows(scope, "readwrite", (s) => s.delete([kind, id]));
export const allRows = <T,>(scope: DraftScope, kind: RowKind) => rows<T[]>(scope, "readonly", (s) => s.getAll(IDBKeyRange.bound([kind], [kind, []])));

/** which files are on this device */
export const heldFiles = async (scope: DraftScope) => new Set((await rows(scope, "readonly", (s) => s.getAllKeys(IDBKeyRange.bound("", "\uffff")))) as string[]);
export const dropBlob = (scope: DraftScope, id: string) => rows(scope, "readwrite", (s) => s.delete(id));

function discard(scope: typeof active, key: string | null) {
  if (key?.startsWith(pointer)) void draftRecord(scope, key, null).catch(() => {});
}

async function storeDraft(scope: typeof active, p: Project, version: number, from?: string): Promise<boolean> {
  let next: string | null = null;
  try {
    const raw = JSON.stringify(p);
    const before = localStorage.getItem(scope.project);
    try {
      localStorage.setItem(scope.project, raw);
    } catch {
      next = pointer + crypto.randomUUID();
      await draftRecord(scope, next, raw);
      if (scope.generation !== version || localStorage.getItem(scope.project) !== before) {
        discard(scope, next);
        return false;
      }
      localStorage.setItem(scope.project, next);
    }
    noteFrom(scope, p.id, from);
    discard(scope, before);
    return true;
  } catch {
    discard(scope, next);
    return false;
  }
}

function noteFrom(scope: DraftScope, id: string, mark?: string) {
  try {
    if (mark) localStorage.setItem(scope.from, `${id} ${mark}`);
    else localStorage.removeItem(scope.from);
  } catch {
    localStorage.removeItem(scope.from);
  }
}
/** the mark of the row this device's draft was made from, when it is known */
export function draftFrom(scope: DraftScope, id: string): string | undefined {
  const [of, mark] = (localStorage.getItem(scope.from) ?? "").split(" ");
  return of === id ? mark : undefined;
}

let list: { saved: (p: Project, scope: DraftScope) => Promise<string | undefined>; madeFrom: (scope: DraftScope, id: string) => string | undefined } | null = null;
/** the list of projects (./cloud.ts) hears about every draft that was saved, and answers with the mark of its row */
export const onSaved = (hear: typeof list) => void (list = hear);

export function saveProject(p: Project, scope = active) {
  const version = ++scope.generation;
  const from = list?.madeFrom(scope, p.id);
  const pending = (scope.pending = storeDraft(scope, p, version, from));
  void list?.saved(p, scope).then(async (mark) => {
    // the row has what the draft has: from here on only a later change makes them differ. Another tab may have saved since
    if (mark && (await pending) && scope.generation === version && draftFrom(scope, p.id) === from) noteFrom(scope, p.id, mark);
  });
  return pending;
}

/**
 * Gives a stored project its files back: uploaded media is read from this browser's storage.
 * `missing` counts the files that are not here (another device, or storage was cleared). Their
 * clips stay on the timeline with an asset that has no `url`: a gap to fill, never a lost edit.
 */
export async function reviveProject(p: Project): Promise<{ project: Project; missing: number }> {
  const scope = active;
  const assets = [];
  let missing = 0;
  for (const a of p.assets) {
    if (a.source === "upload") {
      const blob = blobCache.get(a.id) ?? (await getBlob(a.id));
      if (scope !== active) throw new Error("บัญชีเปลี่ยนแล้ว กรุณาเปิดงานอีกครั้ง");
      if (!blob) {
        missing++;
        assets.push({ ...a, url: "" });
        continue;
      }
      blobCache.set(a.id, blob);
      assets.push({ ...a, url: URL.createObjectURL(blob) });
    } else assets.push(a);
  }
  return { project: { ...p, assets }, missing };
}

/** the draft as it was written, without its files */
export async function readDraft(scope = active): Promise<Project | null> {
  try {
    await scope.pending;
    let raw = localStorage.getItem(scope.project);
    if (raw?.startsWith(pointer)) raw = await draftRecord(scope, raw);
    return raw ? (JSON.parse(raw) as Project) : null;
  } catch {
    return null;
  }
}

/** Loads the saved project and re-creates object URLs for uploaded media. */
export async function loadProject(scope = active): Promise<Project | null> {
  const p = await readDraft(scope);
  if (!p || scope !== active) return null;
  return reviveProject(p).then((r) => r.project, () => null);
}

/** changes whenever the draft is saved: tells whether the creator worked on it since */
export function draftMark(): string | null {
  try {
    const raw = localStorage.getItem(active.project);
    if (!raw || raw.startsWith(pointer)) return raw;
    let h = 0;
    for (let i = 0; i < raw.length; i++) h = (Math.imul(h, 31) + raw.charCodeAt(i)) | 0;
    return `${raw.length}:${h}`;
  } catch {
    return null;
  }
}

export function clearSavedProject() {
  try {
    const scope = active;
    scope.generation++;
    const previous = localStorage.getItem(scope.project);
    localStorage.removeItem(scope.project);
    localStorage.removeItem(scope.from);
    discard(scope, previous);
  } catch {
    /* ignore */
  }
}

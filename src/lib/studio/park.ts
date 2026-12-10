"use client";

/**
 * Keeps the clips someone picked while they go and sign in.
 *
 * Signing in with email stays inside the app, so the in-memory hand-off (useIntake) is enough.
 * Signing in with Google leaves the site and reloads it, which empties memory: the files are
 * also written to IndexedDB (the browser stores File objects as they are) and read back once.
 * Best effort: if the browser refuses (private mode, no space) the person picks the clips again.
 */
import type { Intake } from "./intake";

const DB = "edity-park";
const STORE = "intake";
const KEY = "pending";
/** a parked intake older than this is someone else's errand */
const MAX_AGE_MS = 30 * 60_000;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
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

/** resolves false when the files could not be kept (the caller carries on either way) */
export async function saveParked(i: Intake): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  try {
    // large clips can take a while to copy: don't hold the sign-in page back for more than a few seconds
    return await Promise.race([
      run("readwrite", (s) => s.put({ at: Date.now(), intake: i }, KEY)).then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 6000)),
    ]);
  } catch {
    return false;
  }
}

/** the parked intake, once: it is removed as it is read */
export async function takeParked(): Promise<Intake | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const row = await run<{ at: number; intake: Intake } | undefined>("readonly", (s) => s.get(KEY));
    if (!row) return null;
    await run("readwrite", (s) => s.delete(KEY)).catch(() => undefined);
    if (Date.now() - row.at > MAX_AGE_MS || !row.intake?.footage?.length) return null;
    return row.intake;
  } catch {
    return null;
  }
}

export function clearParked() {
  if (typeof indexedDB === "undefined") return;
  run("readwrite", (s) => s.delete(KEY)).catch(() => undefined);
}

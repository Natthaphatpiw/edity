"use client";

/**
 * The projects of one account on this device. Each is kept as two rows: a card for lists, and its
 * timeline. The editor's draft (./persist.ts) is one of them, and writes here every time it is saved.
 * ./cloud.ts keeps them in step with the account.
 */
import { create } from "zustand";
import type { CloudProject } from "../api/types";
import { allRows, currentDraft, dropBlob, dropRow, getRow, heldFiles, onSaved, putRow, type DraftScope } from "./persist";
import { projectDuration } from "./ops";
import type { AspectRatio, Project } from "./types";

/** a project on this device */
export interface Held {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  duration: number;
  thumb?: string;
  /** asset ids of the user's own files */
  files: string[];
  /** ms; the last change, made here or taken from the account */
  changed: number;
  /** `changed` of what the account has. Not the same: there is something to send */
  synced?: number;
  /** the account's version this device has; 0 = the account has none */
  base: number;
  /** a save whose answer never came */
  saveId?: string;
  keepFiles: boolean;
  /** why it only lives here: the plan holds no more projects, no room for its files, or it is too large */
  stay?: "plan" | "storage" | "big";
}

/** one line of the list: on this device, in the account, or both */
export interface ProjectCard {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  duration: number;
  thumb?: string;
  changed: number;
  /** its timeline is on this device */
  here: boolean;
  /** the account has it */
  kept: boolean;
  /** something was not sent yet */
  dirty: boolean;
  keepFiles: boolean;
  stay?: Held["stay"];
  /** the device that changed it last, when the account has it */
  device?: string;
  files: number;
  /** of those, not on this device */
  gaps: number;
  /** of those, kept in the account */
  filesKept: number;
}

interface ProjectsState {
  /** null until they were read */
  cards: ProjectCard[] | null;
  /** files on their way, 0..100 of all that are left */
  busy: Record<string, { to: "account" | "device"; pct: number }>;
  /** off: nobody is signed in, so everything stays here */
  sync: "off" | "going" | "done" | "offline";
  /** how many the plan keeps in the account */
  max?: number;
}
export const useProjects = create<ProjectsState>(() => ({ cards: null, busy: {}, sync: "off" }));

export const isDirty = (h: Held) => h.changed !== h.synced;
export const signedInScope = (s: DraftScope) => s.key.startsWith("user:");

/** the timeline without what belongs to one device: addresses of files, thumbnails, AI uploads */
export const timelineOf = (p: Project): Project => ({
  ...p,
  assets: p.assets.map((a) => ({ ...a, thumbnail: undefined, gemini: undefined, url: a.source === "upload" ? "" : a.url })),
});
const textOf = (p: Project) => JSON.stringify(timelineOf(p));
const ownFiles = (p: Project) => [...new Set(p.assets.filter((a) => a.source === "upload").map((a) => a.id))];

/** the picture of the first thing on the timeline */
function coverOf(p: Project): string | undefined {
  const pictures = new Map(p.assets.map((a) => [a.id, a.thumbnail]));
  const first = p.clips.filter((c) => "assetId" in c && pictures.get(c.assetId)).sort((a, b) => a.start - b.start)[0];
  const thumb = first && "assetId" in first ? pictures.get(first.assetId) : undefined;
  return thumb && thumb.length <= 60_000 ? thumb : undefined;
}

/* ---------------- the rows ---------------- */

// one change at a time, so a save and an answer from the account never overwrite each other
let line: Promise<unknown> = Promise.resolve();
export function inLine<T>(work: () => Promise<T>): Promise<T> {
  const next = line.then(work, work);
  line = next.catch(() => undefined);
  return next;
}

/** what each timeline looked like when it was last written: drawing a thumbnail is not a change */
const marks = new Map<string, string>();
const markKey = (scope: DraftScope, id: string) => `${scope.key}/${id}`;

export const heldProject = (scope: DraftScope, id: string) => getRow<Held>(scope, "project", id);
export const heldTimeline = (scope: DraftScope, id: string) => getRow<Project>(scope, "timeline", id);
export const heldProjects = (scope: DraftScope) => allRows<Held>(scope, "project");

export async function patchHeld(scope: DraftScope, id: string, change: Partial<Held>) {
  await inLine(async () => {
    const had = await heldProject(scope, id);
    if (had) await putRow(scope, "project", id, { ...had, ...change });
  });
}

/** writes a project down; `as` says what the account has of it when it comes from there */
async function write(scope: DraftScope, p: Project, had: Held | undefined, as: Partial<Held> = {}) {
  await putRow(scope, "timeline", p.id, { ...p, assets: p.assets.map((a) => (a.source === "upload" ? { ...a, url: "" } : a)) });
  const card: Held = {
    base: 0,
    keepFiles: false,
    ...had,
    id: p.id,
    name: p.name,
    aspectRatio: p.aspectRatio,
    duration: projectDuration(p),
    thumb: coverOf(p) ?? had?.thumb,
    files: ownFiles(p),
    changed: Date.now(),
    ...as,
  };
  await putRow(scope, "project", p.id, card);
  marks.set(markKey(scope, p.id), textOf(p));
}

/** the draft was saved: its project follows. An empty one is not worth a line in the list */
export function keep(p: Project, scope = currentDraft()): Promise<void> {
  return inLine(async () => {
    const had = await heldProject(scope, p.id);
    if (!had && !p.clips.length && !p.assets.length) return;
    const key = markKey(scope, p.id);
    if (had && !marks.has(key)) {
      const was = await heldTimeline(scope, p.id);
      if (was) marks.set(key, textOf(was));
    }
    if (had && marks.get(key) === textOf(p)) {
      const thumb = had.thumb ? undefined : coverOf(p);
      if (thumb) await putRow(scope, "project", p.id, { ...had, thumb });
      return;
    }
    await write(scope, p, had, had?.stay === "big" ? { stay: undefined } : {});
  }).then(
    () => refreshCards(scope),
    (e) => console.warn("project list", e),
  );
}
onSaved((p, scope) => void keep(p, scope));

/** what the account sent takes the place of what is here. Answers false when somebody worked on it meanwhile */
export const takeIn = (scope: DraftScope, data: Project, cloud: CloudProject, seen: number | undefined) =>
  inLine(async () => {
    const had = await heldProject(scope, cloud.id);
    if (had && had.changed !== seen) return false;
    const was = new Map(((await heldTimeline(scope, cloud.id))?.assets ?? []).map((a) => [a.id, a]));
    const assets = data.assets.map((a) => {
      const { thumbnail, gemini } = was.get(a.id) ?? {};
      return { ...a, ...(thumbnail ? { thumbnail } : {}), ...(gemini ? { gemini } : {}) };
    });
    const at = Date.parse(cloud.updatedAt);
    await write(scope, { ...data, assets }, had, { thumb: cloud.thumb, changed: at, synced: at, base: cloud.version, saveId: undefined, keepFiles: cloud.keepFiles, stay: undefined });
    return true;
  });

/** this device keeps its own work under a new id and name; the old id is free for the account's version */
export const splitOff = (scope: DraftScope, id: string, as: { id: string; name: string }) =>
  inLine(async () => {
    const [had, data] = [await heldProject(scope, id), await heldTimeline(scope, id)];
    if (!had || !data) return;
    await write(scope, { ...data, ...as }, had, { base: 0, synced: undefined, saveId: undefined, stay: undefined, thumb: had.thumb });
    await drop(scope, id);
  });

async function drop(scope: DraftScope, id: string) {
  await dropRow(scope, "project", id);
  await dropRow(scope, "timeline", id);
  marks.delete(markKey(scope, id));
}

/** takes a project off this device, with the files nothing else here uses */
export const forgetHere = (scope: DraftScope, id: string) =>
  inLine(async () => {
    const files = (await heldProject(scope, id))?.files ?? [];
    await drop(scope, id);
    // other projects, and AI work that was started from this one and still waits
    const rest = JSON.stringify([await allRows(scope, "timeline"), await allRows(scope, "run")]);
    for (const f of files) if (!rest.includes(f)) await dropBlob(scope, f);
  });

/* ---------------- the list ---------------- */

/** the account's list as it was last read, so a change here redraws without asking again */
let account: { key: string; items: CloudProject[] } = { key: "", items: [] };
export const setAccountList = (scope: DraftScope, items: CloudProject[]) => void (account = { key: scope.key, items });
export const accountList = (scope: DraftScope) => (account.key === scope.key ? account.items : []);

export async function refreshCards(scope = currentDraft()) {
  const [rows, files, gone] = await Promise.all([heldProjects(scope), heldFiles(scope), allRows<{ id: string }>(scope, "gone")]).catch(() => [[], new Set<string>(), []] as [Held[], Set<string>, { id: string }[]]);
  if (scope !== currentDraft()) return;
  const cloud = new Map(accountList(scope).map((c) => [c.id, c]));
  const cards = rows.map((h): ProjectCard => {
    const c = cloud.get(h.id);
    return { ...h, here: true, kept: h.base > 0, dirty: isDirty(h), device: c?.device, files: h.files.length, gaps: h.files.filter((f) => !files.has(f)).length, filesKept: c?.filesKept ?? 0 };
  });
  const listed = new Set([...rows, ...gone].map((x) => x.id));
  for (const c of cloud.values()) if (!listed.has(c.id)) cards.push({ ...c, changed: Date.parse(c.updatedAt), here: false, kept: true, dirty: false, gaps: c.files });
  useProjects.setState({ cards: cards.sort((a, b) => b.changed - a.changed) });
}

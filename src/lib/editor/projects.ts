"use client";

/**
 * The projects of one account on this device. Each is kept as two rows: a card for lists, and its
 * timeline. The editor's draft (./persist.ts) is one of them, and writes here every time it is saved.
 * ./cloud.ts keeps them in step with the account, and what is on screen in step with them.
 *
 * The same project can be open in two tabs, and the account can put a newer version in its row. So a
 * tab remembers the `mark` of the row its copy was made from, and a copy never overwrites another row.
 */
import { create } from "zustand";
import type { CloudProject } from "../api/types";
import { allRows, currentDraft, dropBlob, dropRow, getRow, heldFiles, putRow, readDraft, type DraftScope } from "./persist";
import { projectDuration, uid } from "./ops";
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
  /** stands for the timeline in this row: another timeline, another mark */
  mark: string;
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
/** short, and the same for the same work: not for a thumbnail that was drawn, nor the order a database keeps its keys in */
export function markOf(p: Project): string {
  const text = JSON.stringify(timelineOf(p), (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return `${text.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}
const ownFiles = (p: Project) => [...new Set(p.assets.filter((a) => a.source === "upload").map((a) => a.id))];

/** the picture of the first thing on the timeline */
function coverOf(p: Project): string | undefined {
  const pictures = new Map(p.assets.map((a) => [a.id, a.thumbnail]));
  const first = p.clips.filter((c) => "assetId" in c && pictures.get(c.assetId)).sort((a, b) => a.start - b.start)[0];
  const thumb = first && "assetId" in first ? pictures.get(first.assetId) : undefined;
  return thumb && thumb.length <= 60_000 ? thumb : undefined;
}

/* ---------------- the rows ---------------- */

// one change at a time, in every tab: a save and an answer from the account never overwrite each other
let line: Promise<unknown> = Promise.resolve();
export function inLine<T>(work: () => Promise<T>): Promise<T> {
  const turn = () => (navigator.locks ? (navigator.locks.request("edity-project-rows", work) as Promise<T>) : work());
  const next = line.then(turn, turn);
  line = next.catch(() => undefined);
  return next;
}

/** the mark of the row each project on this tab's screen was made from */
const made = new Map<string, string>();
const keyOf = (scope: DraftScope, id: string) => `${scope.key}/${id}`;
export const madeFrom = (scope: DraftScope, id: string) => made.get(keyOf(scope, id));
export const setMadeFrom = (scope: DraftScope, id: string, mark: string | undefined) => void (mark ? made.set(keyOf(scope, id), mark) : made.delete(keyOf(scope, id)));

export const heldProject = (scope: DraftScope, id: string) => getRow<Held>(scope, "project", id);
export const heldTimeline = (scope: DraftScope, id: string) => getRow<Project>(scope, "timeline", id);
export const heldProjects = (scope: DraftScope) => allRows<Held>(scope, "project");

export async function patchHeld(scope: DraftScope, id: string, change: Partial<Held>) {
  await inLine(async () => {
    const had = await heldProject(scope, id);
    if (had) await putRow(scope, "project", id, { ...had, ...change });
  });
}

/** writes a project down and answers with its mark; `as` says what the account has of it when it comes from there */
async function write(scope: DraftScope, p: Project, had: Held | undefined, as: Partial<Held> = {}): Promise<string> {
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
    mark: markOf(p),
    changed: Date.now(),
    ...as,
  };
  await putRow(scope, "project", p.id, card);
  return card.mark;
}

/**
 * What became of a copy that was to be written down.
 * kept: its row has it · older: the row has newer work and this copy has none of its own ·
 * apart: both were worked on · gone: it was deleted in another tab and nothing was done to it since
 */
export type Kept = "kept" | "older" | "apart" | "gone";

/** writes a copy into the row it was made from. An empty project is not worth a line in the list */
export const keepRow = (scope: DraftScope, p: Project): Promise<Kept> =>
  inLine(async () => {
    const had = await heldProject(scope, p.id);
    if (!had && !p.clips.length && !p.assets.length) return "kept";
    const [from, mark] = [madeFrom(scope, p.id), markOf(p)];
    if (had?.mark === mark) {
      const thumb = had.thumb ? undefined : coverOf(p);
      if (thumb) await putRow(scope, "project", p.id, { ...had, thumb });
    } else {
      if (!had && from === mark) return "gone";
      if (had && from !== had.mark) return from === mark ? "older" : "apart";
      await write(scope, p, had, had?.stay === "big" ? { stay: undefined } : {});
    }
    setMadeFrom(scope, p.id, mark);
    return "kept";
  });

/** "ชื่อ (สำเนาจากเครื่องนี้)": a name of 120 letters at most that says why there are two of them */
export function named(name: string, why: "สำเนาจากเครื่องนี้" | "รุ่นที่บันทึกไว้") {
  const plain = name.replace(/( \((สำเนาจากเครื่องนี้|รุ่นที่บันทึกไว้)\))+$/, "");
  return `${[...plain].slice(0, 90).join("")} (${why})`;
}

/**
 * A project that does not come from the list (a finished clip's, one that waited with an AI edit, one handed
 * over with an order), the way it may be opened. When the one in the list was worked on since, this is
 * another version of it and gets an id of its own, the same one when it was opened before.
 */
export async function asOpened(p: Project, scope = currentDraft()): Promise<Project> {
  const rows = await heldProjects(scope);
  const long = projectDuration(p);
  const same = (h: Held) => h.duration === long && h.mark === markOf({ ...p, id: h.id, name: h.name });
  const own = rows.find((h) => h.id === p.id);
  if (!own) {
    // deleted before, and now wanted again
    setMadeFrom(scope, p.id, undefined);
    return p;
  }
  if (same(own)) return { ...p, name: own.name };
  const name = named(p.name, "รุ่นที่บันทึกไว้");
  return { ...p, name, id: rows.find((h) => h.name === name && same(h))?.id ?? uid("prj") };
}

/** a draft from before there was a list gets its line in it. Asked before another project takes its place */
export async function adoptDraft(scope = currentDraft()) {
  const p = await readDraft(scope);
  if (!p || p.id === "prj_initial" || !(p.clips.length || p.assets.length)) return;
  await inLine(async () => {
    if (!(await heldProject(scope, p.id)) && !localStorage.getItem(scope.from)) await write(scope, p, undefined);
  }).catch((e) => console.warn("project list", e));
}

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
    setMadeFrom(scope, as.id, await write(scope, { ...data, ...as }, had, { base: 0, synced: undefined, saveId: undefined, stay: undefined, thumb: had.thumb }));
    await drop(scope, id);
  });

async function drop(scope: DraftScope, id: string) {
  await dropRow(scope, "project", id);
  await dropRow(scope, "timeline", id);
  setMadeFrom(scope, id, undefined);
}

/** a project that is off this device, until the account has answered. Its files wait with it */
export interface Gone {
  id: string;
  /** the account's version this device had: newer work of another device is not deleted with it */
  version: number;
  /** a save of this device whose answer had not come */
  saveId?: string;
  files: string[];
}

/** takes a project off this device. `wait`: the account is told first, and its files stay until then */
export const forgetHere = (scope: DraftScope, id: string, wait?: { version: number }) =>
  inLine(async () => {
    const had = await heldProject(scope, id);
    const gone: Gone = { id, version: wait?.version ?? 0, saveId: had?.saveId, files: had?.files ?? [] };
    if (wait) await putRow(scope, "gone", id, gone);
    await drop(scope, id);
    if (!wait) await dropFiles(scope, gone.files);
    return gone;
  });

/** the account has answered: the files go too, but for those of clips in the video library */
export const letGo = (scope: DraftScope, g: Gone, inClips: string[]) =>
  inLine(async () => {
    await dropRow(scope, "gone", g.id);
    await dropFiles(scope, g.files.filter((f) => !inClips.includes(f)));
  });

/** deletes files nothing else here uses: other projects, and AI work that was started from this one and still waits */
async function dropFiles(scope: DraftScope, files: string[]) {
  const rest = JSON.stringify([await allRows(scope, "timeline"), await allRows(scope, "run")]);
  for (const f of files) if (!rest.includes(f)) await dropBlob(scope, f);
}

/* ---------------- the list ---------------- */

/** the account's list as it was last read, so a change here redraws without asking again */
let account: { key: string; items: CloudProject[] } = { key: "", items: [] };
export const setAccountList = (scope: DraftScope, items: CloudProject[]) => void (account = { key: scope.key, items });
export const accountList = (scope: DraftScope) => (account.key === scope.key ? account.items : []);

export async function refreshCards(scope = currentDraft()) {
  const [rows, files, gone] = await Promise.all([heldProjects(scope), heldFiles(scope), allRows<Gone>(scope, "gone")]).catch(() => [[], new Set<string>(), []] as [Held[], Set<string>, Gone[]]);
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

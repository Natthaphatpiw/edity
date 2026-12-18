"use client";

/**
 * Keeps the projects of this device in step with the account (/v1/projects). Timelines go up by
 * themselves; footage only for a project with `keepFiles`. The rules, shared with the two apps, are in
 * docs/EDITOR_FORMAT.md section 7.7. In short: the newer version takes the place of one nobody touched,
 * and work that was made on an older version is kept beside it as a copy. Two timelines are never merged.
 *
 * The screen follows the same rule towards the list on this device: see `keep`.
 */
import { api, ApiError, getToken } from "../api/client";
import { useSession } from "../api/session";
import type { CloudProject, CloudProjectDetail, CloudProjects, DeletedProject, PlanState, ProjectFile, SavedProject, SaveProjectRequest } from "../api/types";
import { uploadFile, uploadStatus } from "../api/upload";
import { clearChat, useAIChat } from "../ai/chat-store";
import { resetAIMemory } from "../ai/pipeline-client";
import { missingPictures, probeFile } from "./media";
import { createProject, uid } from "./ops";
import { allRows, blobCache, currentDraft, draftFrom, dropRow, getBlob, heldFiles, loadProject, onSaved, putBlob, reviveProject, saveProject, type DraftScope } from "./persist";
import { accountList, forgetHere, heldProject, heldProjects, heldTimeline, inLine, isDirty, keepRow, letGo, madeFrom, markOf, named, patchHeld, refreshCards, setAccountList, setMadeFrom, signedInScope, splitOff, takeIn, timelineOf, useProjects, type Gone, type Held, type Kept } from "./projects";
import { useEditor } from "./store";
import type { MediaAsset, Project } from "./types";

const MAX_BYTES = 3_500_000;
/** one read of a file: short enough for the server to finish, and lost alone when the line drops */
const PIECE = 8 * 1024 * 1024;
const MIME: Record<MediaAsset["kind"], string> = { video: "video/mp4", audio: "audio/mpeg", image: "image/jpeg" };

const path = (id: string) => `/v1/projects/${encodeURIComponent(id)}`;
/** every call says whose projects these are: somebody else may have signed in from another tab by now */
const call = <T,>(scope: DraftScope, at: string, o: { method?: string; body?: unknown; keepalive?: boolean } = {}) =>
  api<T>(at, { ...o, headers: { "x-edity-account": ownerOf(scope) } });
const ownerOf = (scope: DraftScope) => decodeURIComponent(scope.key.slice("user:".length));
/** this one project's own trouble. A lost line, a busy server or another account is everyone's, and ends the round */
const itsOwn = (e: unknown) => e instanceof ApiError && ![0, 401, 429, 502, 503, 504].includes(e.status) && e.code !== "account";
const worthKeeping = (p: Project) => p.clips.length > 0 || p.assets.length > 0;
const inEditor = (id: string) => useEditor.getState().project.id === id;

function thisDevice(): string {
  const ua = navigator.userAgent;
  const on = /iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1 ? "iPad" : /iPhone/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : "";
  return on ? `เว็บบน ${on}` : "เว็บ";
}

/** two tabs of this browser share the rows: only one of them talks to the account at a time */
const alone = async (scope: DraftScope, work: () => Promise<void>): Promise<void> => {
  if (navigator.locks) await navigator.locks.request(`edity-projects:${scope.key}`, work);
  else await work();
};

const setBusy = (id: string, to: "account" | "device", pct: number | null) =>
  useProjects.setState((s) => {
    const now = pct === null ? undefined : Math.round(pct);
    if (s.busy[id]?.to === to && s.busy[id]?.pct === now) return s;
    const busy = { ...s.busy };
    if (now === undefined) delete busy[id];
    else busy[id] = { to, pct: now };
    return { busy };
  });

/* ---------------- the screen and the list ---------------- */

/** a name between Thai words, with a space where it is Latin: "จาก iPhone แล้ว", "จากอีกแท็บแล้ว" */
const among = (by: string) => by.replace(/^(?=[a-z])/i, " ").replace(/(?<=[a-z])$/i, " ");
const keptApart = (by: string) => useEditor.getState().say(`${among(by).trimStart()}แก้โปรเจกต์นี้ไว้ก่อนแล้ว งานบนหน้าจอนี้จึงเก็บแยกเป็นสำเนา`);
/** projects that were on this tab's screen and go on there under another id */
const moved = new Set<string>();

/** what is on screen goes on under another id and name, undo included */
function rename(id: string, as: { id: string; name: string }): Project {
  const give = (p: Project) => (p.id === id ? { ...p, ...as } : p);
  moved.add(id);
  useEditor.setState((s) => ({ project: give(s.project), past: s.past.map(give), future: s.future.map(give) }));
  return useEditor.getState().project;
}

/**
 * Writes a project down in the list. Its row can hold something else by now, from another tab (`by`) or from the
 * account: a copy nobody touched follows it, and one that was worked on goes on beside it. Neither takes the other's place.
 */
export async function keep(p: Project, scope = currentDraft(), by = "อีกแท็บ"): Promise<Kept | undefined> {
  try {
    const how = await keepRow(scope, p);
    // น้อง Edity needs the project as it is. The draft has it meanwhile, and the next round looks again
    const atWork = inEditor(p.id) && useAIChat.getState().busy;
    if (how === "older" && !atWork) await follow(scope, p.id, by);
    if (how === "apart" && !atWork) await goApart(scope, p, by);
    await refreshCards(scope);
    return how;
  } catch (e) {
    console.warn("project list", e);
  }
}
onSaved({ saved: async (p, scope) => ((await keep(p, scope)) === "kept" ? madeFrom(scope, p.id) : undefined), madeFrom });

/** a project of this device with its row, read together */
const readHeld = (scope: DraftScope, id: string) => inLine(async () => ({ row: await heldProject(scope, id), data: await heldTimeline(scope, id) }));

/** the newer version goes on screen. The place on the timeline stays, undo starts again */
async function follow(scope: DraftScope, id: string, by: string) {
  const { row, data } = await readHeld(scope, id);
  if (!row || !data) return;
  const { project, missing } = await reviveProject(data);
  const open = useEditor.getState().project;
  if (open.id !== id || scope !== currentDraft()) return;
  // worked on while the files were read
  if (markOf(open) !== madeFrom(scope, id)) return goApart(scope, open, by);
  setMadeFrom(scope, id, row.mark);
  useEditor.setState({ project, past: [], future: [], selection: [], gestureBase: null });
  if (by) useEditor.getState().say(`อัปเดตงานล่าสุดจาก${among(by)}แล้ว`);
  await saveProject(project, scope);
  void drawPictures(project.assets);
  if (missing) void bringFiles(id).catch((e) => console.warn("project files", e));
}

/** both were worked on: this copy gets a row of its own, and the other one stays as it is */
async function goApart(scope: DraftScope, p: Project, by: string) {
  const as = { id: uid("prj"), name: named(p.name, "สำเนาจากเครื่องนี้") };
  const had = await heldProject(scope, p.id);
  const open = inEditor(p.id);
  // an earlier save of what is on screen under its new id already
  if (!open && moved.has(p.id)) return;
  moved.add(p.id);
  const mine = open ? rename(p.id, as) : { ...p, ...as };
  if (open) {
    keptApart(by || "อีกแท็บ");
    await saveProject(mine, scope);
  }
  await keepRow(scope, mine);
  if (had?.keepFiles) await patchHeld(scope, as.id, { keepFiles: true });
}

/** puts this device's draft on screen when the editor opens. `still`: whether it is still open */
export async function openDraft(scope: DraftScope, still: () => boolean) {
  const p = await loadProject(scope);
  if (!still()) return;
  const ed = useEditor.getState();
  // every project starts under an id of its own: the one a fresh page has is the same everywhere
  if (!p) return ed.replaceProject({ ...ed.project, id: uid("prj") });
  const own = p.id === "prj_initial" ? { ...p, id: uid("prj") } : p;
  setMadeFrom(scope, own.id, draftFrom(scope, own.id));
  ed.replaceProject(own);
  if (own !== p) await saveProject(own, scope);
  // deleted in another tab, and nothing was done to it since
  if ((await keep(own, scope, "")) === "gone" && still()) return ed.replaceProject(createProject());
  const open = useEditor.getState().project;
  if (open.assets.some((a) => a.source === "upload" && !a.url)) void bringFiles(open.id).catch(() => undefined);
}

/* ---------------- one project ---------------- */

/** sends what changed. The caller knows the account has no newer version, or finds out here */
async function push(scope: DraftScope, id: string): Promise<void> {
  const [h, data] = [await heldProject(scope, id), await heldTimeline(scope, id)];
  if (!h || !data) return;
  const body: SaveProjectRequest = { baseVersion: h.base, data: timelineOf(data), device: thisDevice(), thumb: h.thumb, keepFiles: h.keepFiles, saveId: crypto.randomUUID() };
  const bytes = new TextEncoder().encode(JSON.stringify(body)).byteLength;
  if (bytes > MAX_BYTES) return patchHeld(scope, id, { stay: "big" });
  await patchHeld(scope, id, { saveId: body.saveId });
  try {
    const r = await call<SavedProject>(scope, path(id), { method: "PUT", body, keepalive: bytes < 60_000 });
    await patchHeld(scope, id, { base: r.project.version, synced: h.changed, saveId: undefined, keepFiles: r.project.keepFiles, ...(h.stay === "storage" ? {} : { stay: undefined }) });
    noteInList(scope, r.project);
    if (r.missing.length) await upload(scope, id, r.missing);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    if (e.status === 409 && e.code === "conflict") {
      const newer = (e.body as { project: CloudProject }).project;
      // the answer to our own last save got lost: the account has it all the same
      if (h.saveId && newer.saveId === h.saveId) {
        await patchHeld(scope, id, { base: newer.version });
        return push(scope, id);
      }
      return split(scope, h, newer);
    }
    if (e.code === "deleted") {
      // deleted on another device, worked on here since: it is a new project again
      await patchHeld(scope, id, { base: 0 });
      return push(scope, id);
    }
    if (e.code === "plan") return patchHeld(scope, id, { stay: "plan" });
    if (e.status === 413) return patchHeld(scope, id, { stay: e.code === "storage" ? "storage" : "big" });
    throw e;
  }
}

/** takes the account's version, when nobody works on the one here */
async function pull(scope: DraftScope, id: string): Promise<void> {
  const seen = (await heldProject(scope, id))?.changed;
  const d = await call<CloudProjectDetail>(scope, path(id));
  // what is on screen may be newer than what was saved
  if (inEditor(id)) await keep(useEditor.getState().project, scope);
  if (!d.data || !(await takeIn(scope, d.data, d.project, seen)) || scope !== currentDraft()) return;
  noteInList(scope, d.project);
  if (inEditor(id)) await keep(useEditor.getState().project, scope, d.project.device || "อีกเครื่อง");
}

/** both were worked on: the account's keeps its name, the one here goes on as a copy */
async function split(scope: DraftScope, h: Held, newer: CloudProject) {
  const as = { id: uid("prj"), name: named(h.name, "สำเนาจากเครื่องนี้") };
  await splitOff(scope, h.id, as);
  if (inEditor(h.id)) {
    await saveProject(rename(h.id, as), scope);
    keptApart(newer.device || "อีกเครื่อง");
  }
  await pull(scope, h.id);
  await push(scope, as.id);
}

const noteInList = (scope: DraftScope, p: CloudProject) => setAccountList(scope, [p, ...accountList(scope).filter((x) => x.id !== p.id)]);

/** sends the files this device has */
async function upload(scope: DraftScope, id: string, missing: string[]) {
  const status = await uploadStatus();
  const assets = new Map(((await heldTimeline(scope, id))?.assets ?? []).map((a) => [a.id, a]));
  const files: { a: MediaAsset; blob: Blob }[] = [];
  for (const m of missing) {
    const a = assets.get(m);
    const blob = a && (await getBlob(m, scope));
    if (a && blob) files.push({ a, blob });
  }
  if (!files.length || !status?.ready) return;
  const { storage, plans, plan } = await api<PlanState>("/v1/hub/plan");
  let room = storage.limitBytes - storage.usedBytes;
  const all = files.reduce((s, f) => s + f.blob.size, 0) || 1;
  let sent = 0;
  let stay: Held["stay"];
  setBusy(id, "account", 0);
  try {
    for (const { a, blob } of files) {
      if (scope !== currentDraft()) return;
      // turned off, or deleted, while the files before this one went up
      if (!(await heldProject(scope, id))?.keepFiles) return;
      if (blob.size > room || blob.size > plans[plan].maxVideoBytes) {
        stay = "storage";
        continue;
      }
      const url = await uploadFile(blob, {
        as: { kind: "project" },
        account: ownerOf(scope),
        name: a.name,
        contentType: /^(video|image|audio)\//.test(blob.type) ? blob.type : MIME[a.kind],
        onProgress: (pct) => setBusy(id, "account", ((sent + (blob.size * pct) / 100) / all) * 100),
      });
      await call(scope, "/v1/projects/files", { body: { assetId: a.id, url, name: a.name } });
      sent += blob.size;
      room -= blob.size;
    }
    await patchHeld(scope, id, { stay });
    noteInList(scope, (await call<CloudProjectDetail>(scope, `${path(id)}?have=${(await heldProject(scope, id))?.base ?? 0}`)).project);
  } finally {
    setBusy(id, "account", null);
  }
}

/* ---------------- everything ---------------- */

async function wholeList(scope: DraftScope): Promise<{ items: CloudProject[]; max: number }> {
  let items: CloudProject[] = [];
  for (let cursor: string | null = ""; cursor !== null; ) {
    const p: CloudProjects = await call(scope, `/v1/projects?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    items = [...items, ...p.items.filter((x) => !items.some((y) => y.id === x.id))];
    if (p.nextCursor === null) return { items, max: p.max };
    cursor = p.nextCursor;
  }
  return { items, max: 0 };
}

/** deletes it in the account too, and then its files here. What another device did since is not deleted with it: the project comes back in the list */
async function tellGone(scope: DraftScope, g: Gone) {
  const ask = (version: number) =>
    call<DeletedProject>(scope, `${path(g.id)}?version=${version}`, { method: "DELETE" }).catch((e) => {
      if (e instanceof ApiError && e.code === "conflict") return (e.body as { project: CloudProject }).project;
      throw e;
    });
  let r = await ask(g.version);
  // the last save of this device got there after all
  if (!("ok" in r) && g.saveId && r.saveId === g.saveId) r = await ask(r.version);
  if ("ok" in r) return letGo(scope, g, r.inClips);
  await dropRow(scope, "gone", g.id);
  useEditor.getState().say(`${among(r.device || "อีกเครื่อง").trimStart()}ทำงานต่อใน “${r.name}” แล้ว จึงยังไม่ลบ`);
}

async function everything(scope: DraftScope) {
  let failed: unknown;
  const alike = (e: unknown) => {
    if (!itsOwn(e)) throw e;
    console.warn("project", e);
    failed ??= e;
  };
  for (const g of await allRows<Gone>(scope, "gone")) await tellGone(scope, g).catch(alike);
  const { items, max } = await wholeList(scope);
  if (scope !== currentDraft()) return;
  setAccountList(scope, items);
  useProjects.setState({ max });
  const open = useEditor.getState().project;
  if (worthKeeping(open)) await keep(open, scope);
  await refreshCards(scope);

  for (const { id } of (await heldProjects(scope)).sort((a, b) => b.changed - a.changed)) {
    if (scope !== currentDraft()) return;
    await one(scope, id, max).catch(alike);
    await refreshCards(scope);
  }
  if (failed) throw failed;
}

async function one(scope: DraftScope, id: string, max: number) {
  let h = await heldProject(scope, id);
  if (!h) return;
  const c = accountList(scope).find((x) => x.id === id);
  // น้อง Edity is at work on this one and needs it as it is; the next round looks again
  const atWork = inEditor(id) && useAIChat.getState().busy;
  if (c && c.version !== h.base) {
    if (h.saveId && c.saveId === h.saveId) await patchHeld(scope, id, { base: c.version });
    else if (atWork) return;
    else if (isDirty(h)) await split(scope, h, c);
    else await pull(scope, id);
  } else if (!c && h.base) {
    // asked by name before anything is taken away: a list can be a moment old
    const gone = await call(scope, path(id)).then(() => false, (e) => (e instanceof ApiError && e.code === "deleted" ? true : Promise.reject(e)));
    if (gone && !isDirty(h) && !inEditor(id)) await tellGone(scope, await forgetHere(scope, id, { version: h.base }));
    else if (gone) await patchHeld(scope, id, { base: 0, ...(isDirty(h) ? { synced: undefined } : {}) });
  }
  h = await heldProject(scope, id);
  if (!h) return;
  const full = h.stay === "plan" && accountList(scope).length >= max;
  if (isDirty(h) && !full && h.stay !== "big") await push(scope, id);
  else if (c && h.keepFiles && c.filesKept < c.files) {
    const d = await call<CloudProjectDetail>(scope, `${path(id)}?have=${h.base}`);
    await upload(scope, id, h.files.filter((f) => !d.files.some((x) => x.assetId === f)));
  }
}

let round: { scope: DraftScope; again: boolean; done: Promise<void> } | null = null;

/** one round over every project. Asked for while one runs, it runs once more */
export function syncProjects(): Promise<void> {
  const scope = currentDraft();
  if (!signedInScope(scope) || !getToken()) {
    useProjects.setState({ sync: "off" });
    return refreshCards(scope);
  }
  if (round?.scope === scope) {
    round.again = true;
    return round.done;
  }
  const mine: NonNullable<typeof round> = { scope, again: false, done: Promise.resolve() };
  round = mine;
  mine.done = (async () => {
    useProjects.setState({ sync: "going" });
    try {
      do {
        mine.again = false;
        await alone(scope, () => everything(scope));
      } while (mine.again && scope === currentDraft());
      if (scope === currentDraft()) useProjects.setState({ sync: "done" });
    } catch (e) {
      // no line, or a server that is busy: everything is safe here, and the next round tries again
      if (scope === currentDraft()) useProjects.setState({ sync: "offline" });
      // somebody else signed in from another tab: this one reads who it is
      if (e instanceof ApiError && e.code === "account") void useSession.getState().hydrate();
      console.warn("projects", e);
    } finally {
      if (round === mine) round = null;
      await refreshCards(scope);
    }
  })();
  return mine.done;
}

let soon: ReturnType<typeof setTimeout> | undefined;
/** a few seconds after the last change */
export function syncSoon(ms = 4000) {
  clearTimeout(soon);
  soon = setTimeout(() => void syncProjects(), ms);
}

/* ---------------- opening, starting, deleting ---------------- */

/** puts a project of this device on screen */
async function show(scope: DraftScope, id: string) {
  const { row, data } = await readHeld(scope, id);
  if (!row || !data) throw new Error("เปิดโปรเจกต์นี้ไม่ได้ ลองอีกครั้ง");
  const { project, missing } = await reviveProject(data);
  setMadeFrom(scope, id, row.mark);
  moved.delete(id);
  if (!(await saveProject(project, scope))) throw new Error("บันทึกร่างในเครื่องไม่ได้ ตรวจพื้นที่ว่างแล้วลองอีกครั้ง");
  const ed = useEditor.getState();
  resetAIMemory();
  clearChat();
  ed.setPlaying(false);
  ed.replaceProject(project);
  void drawPictures(project.assets);
  if (missing) void bringFiles(id).catch((e) => console.warn("project files", e));
}

/** what is on screen is written down before another project takes its place */
async function putAway(scope: DraftScope) {
  const open = useEditor.getState().project;
  if (worthKeeping(open)) {
    await saveProject(open, scope);
    await keep(open, scope);
  }
}

export async function openHeldProject(id: string) {
  const scope = currentDraft();
  await putAway(scope);
  // one that is only in the account comes here first
  if (!(await heldProject(scope, id))) await pull(scope, id);
  await show(scope, id);
  await refreshCards(scope);
}

export async function startProject() {
  const scope = currentDraft();
  await putAway(scope);
  const p = createProject();
  await saveProject(p, scope);
  resetAIMemory();
  clearChat();
  useEditor.getState().setPlaying(false);
  useEditor.getState().replaceProject(p);
}

/** from this device and from the account, so from every other device too */
export async function deleteProject(id: string) {
  const scope = currentDraft();
  const version = (await heldProject(scope, id))?.base || accountList(scope).find((c) => c.id === id)?.version || 0;
  if (inEditor(id)) {
    const p = createProject();
    await saveProject(p, scope);
    useEditor.getState().replaceProject(p);
  }
  // without a line the account hears about it later, and the files wait for its answer
  const told = signedInScope(scope);
  await forgetHere(scope, id, told ? { version } : undefined);
  setAccountList(scope, accountList(scope).filter((c) => c.id !== id));
  await refreshCards(scope);
  if (told) void syncProjects();
}

/** turns "keep the files too" on or off */
export async function setKeepFiles(id: string, on: boolean) {
  const scope = currentDraft();
  await patchHeld(scope, id, { keepFiles: on, changed: Date.now(), stay: undefined });
  await refreshCards(scope);
  await syncProjects();
}

/* ---------------- footage of another device ---------------- */

/** a connection that brings nothing for this long is dropped and asked again; what it brought stays */
const QUIET = 15_000;

async function read(f: ProjectFile, onBytes: (n: number) => void): Promise<Blob> {
  const parts: Blob[] = [];
  let at = 0;
  for (let tries = 0; at < f.bytes; ) {
    const stop = new AbortController();
    const room: BlobPart[] = [];
    let came = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => stop.abort(), QUIET);
    };
    try {
      listen();
      const r = await fetch(f.url, { headers: { range: `bytes=${at}-${Math.min(f.bytes, at + PIECE) - 1}` }, signal: stop.signal });
      if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
      // a server that sends the whole file anyway
      if (r.status === 200) {
        parts.length = 0;
        at = 0;
      }
      const body = r.body.getReader();
      for (let next = await body.read(); !next.done; next = await body.read()) {
        room.push(next.value);
        came += next.value.length;
        onBytes(at + came);
        listen();
      }
      if (!came) throw new Error("empty");
    } catch (e) {
      if (!came && ++tries > 3) throw e;
      await new Promise((done) => setTimeout(done, 1000 * Math.max(1, tries)));
    } finally {
      clearTimeout(quiet);
    }
    if (came) {
      parts.push(new Blob(room));
      at += came;
      tries = 0;
    }
  }
  return new Blob(parts, { type: f.contentType });
}

/** a file is here now: every version of the project on screen gets it, undo included */
function arrived(assetId: string, blob: Blob) {
  blobCache.set(assetId, blob);
  const url = URL.createObjectURL(blob);
  const give = (p: Project): Project => (p.assets.some((a) => a.id === assetId && !a.url) ? { ...p, assets: p.assets.map((a) => (a.id === assetId ? { ...a, url } : a)) } : p);
  useEditor.setState((s) => ({ project: give(s.project), past: s.past.map(give), future: s.future.map(give) }));
  void drawPictures(useEditor.getState().project.assets.filter((a) => a.id === assetId));
}
async function drawPictures(assets: MediaAsset[]) {
  const pics = await missingPictures(assets.filter((a) => a.url));
  if (Object.keys(pics).length) useEditor.setState((s) => ({ project: { ...s.project, assets: s.project.assets.map((a) => (pics[a.id] && !a.thumbnail ? { ...a, thumbnail: pics[a.id] } : a)) } }));
}

const bringing = new Set<string>();
/** reads the files of a project that the account has and this device does not, those used first first */
export async function bringFiles(id: string) {
  const scope = currentDraft();
  if (!signedInScope(scope) || bringing.has(id)) return;
  bringing.add(id);
  try {
    const [h, data, here] = [await heldProject(scope, id), await heldTimeline(scope, id), await heldFiles(scope)];
    if (!h?.base || !data) return;
    const d = await call<CloudProjectDetail>(scope, `${path(id)}?have=${h.base}`);
    const first = (f: ProjectFile) => Math.min(...data.clips.filter((c) => "assetId" in c && c.assetId === f.assetId).map((c) => c.start), Infinity);
    const want = d.files.filter((f) => h.files.includes(f.assetId) && !here.has(f.assetId)).sort((a, b) => first(a) - first(b));
    const all = want.reduce((s, f) => s + f.bytes, 0) || 1;
    let got = 0;
    for (const f of want) {
      if (scope !== currentDraft()) return;
      setBusy(id, "device", (got / all) * 100);
      const blob = await read(f, (n) => setBusy(id, "device", ((got + n) / all) * 100));
      const file = new File([blob], f.name || data.assets.find((a) => a.id === f.assetId)?.name || f.assetId, { type: f.contentType });
      await putBlob(f.assetId, file, scope);
      if (scope !== currentDraft()) return;
      arrived(f.assetId, file);
      got += f.bytes;
    }
  } finally {
    bringing.delete(id);
    setBusy(id, "device", null);
    await refreshCards(scope);
  }
}

/** the length or size two copies of one file share; a phone and a browser differ by a few hundredths of a second */
const sameFile = (a: MediaAsset, b: MediaAsset) => a.kind === b.kind && (a.kind === "image" ? a.width === b.width && a.height === b.height : Math.abs(a.duration - b.duration) < 0.5);

/** fills a gap with a file picked on this device. It takes the place of the missing one, so the cut stays as it is */
export async function fillGap(gap: MediaAsset, file: File) {
  const found = await probeFile(file, gap.id);
  URL.revokeObjectURL(found.url);
  if (!sameFile(gap, found)) {
    const was = gap.kind === "image" ? `${gap.width} x ${gap.height} พิกเซล` : `ยาว ${Math.round(gap.duration)} วินาที`;
    throw new Error(`ไฟล์นี้ไม่ตรงกับที่ใช้ในโปรเจกต์ ของเดิม ${was}`);
  }
  const scope = currentDraft();
  await putBlob(gap.id, file, scope);
  arrived(gap.id, file);
  await refreshCards(scope);
  // the account may be waiting for this file
  if ((await heldProject(scope, useEditor.getState().project.id))?.keepFiles) void syncProjects();
}

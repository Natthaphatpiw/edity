"use client";

/**
 * Keeps the projects of this device in step with the account (/v1/projects). Timelines go up by
 * themselves; footage only for a project with `keepFiles`. The rules, shared with the two apps, are in
 * docs/EDITOR_FORMAT.md section 7.7. In short: the newer version takes the place of one nobody touched,
 * and work that was made on an older version is kept beside it as a copy. Two timelines are never merged.
 */
import { api, ApiError, getToken } from "../api/client";
import { blobFileName, uploadStatus, uploadToBlob } from "../api/blob-upload";
import { useSession } from "../api/session";
import type { CloudProject, CloudProjectDetail, CloudProjects, PlanState, ProjectFile, SavedProject, SaveProjectRequest } from "../api/types";
import { clearChat, useAIChat } from "../ai/chat-store";
import { resetAIMemory } from "../ai/pipeline-client";
import { missingPictures, probeFile } from "./media";
import { createProject, uid } from "./ops";
import { allRows, blobCache, currentDraft, dropRow, getBlob, heldFiles, putBlob, putRow, reviveProject, saveProject, type DraftScope } from "./persist";
import { accountList, forgetHere, heldProject, heldProjects, heldTimeline, isDirty, keep, patchHeld, refreshCards, setAccountList, signedInScope, splitOff, takeIn, timelineOf, useProjects, type Held } from "./projects";
import { useEditor } from "./store";
import type { MediaAsset, Project } from "./types";

const MAX_BYTES = 3_500_000;
/** one read of a file: short enough for the server to finish, and lost alone when the line drops */
const PIECE = 8 * 1024 * 1024;
const MIME: Record<MediaAsset["kind"], string> = { video: "video/mp4", audio: "audio/mpeg", image: "image/jpeg" };

const path = (id: string) => `/v1/projects/${encodeURIComponent(id)}`;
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
    const busy = { ...s.busy };
    if (pct === null) delete busy[id];
    else busy[id] = { to, pct: Math.round(pct) };
    return { busy };
  });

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
    const r = await api<SavedProject>(path(id), { method: "PUT", body, keepalive: bytes < 60_000 });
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
    if (e.status === 413) return patchHeld(scope, id, { stay: "big" });
    throw e;
  }
}

/** takes the account's version, when nobody works on the one here */
async function pull(scope: DraftScope, id: string): Promise<void> {
  const seen = (await heldProject(scope, id))?.changed;
  const d = await api<CloudProjectDetail>(path(id));
  // what is on screen may be newer than what was saved
  const open = useEditor.getState().project;
  if (open.id === id) await keep(open, scope);
  if (!d.data || !(await takeIn(scope, d.data, d.project, seen)) || scope !== currentDraft()) return;
  noteInList(scope, d.project);
  if (!inEditor(id)) return;
  await show(scope, id, true);
  useEditor.getState().say(`อัปเดตงานล่าสุดจาก${d.project.device ? ` ${d.project.device}` : "อีกเครื่อง"}แล้ว`);
}

/** both were worked on: the account's keeps its name, the one here goes on as a copy */
async function split(scope: DraftScope, h: Held, newer: CloudProject) {
  const tail = " (สำเนาจากเครื่องนี้)";
  const as = { id: uid("prj"), name: `${h.name.replace(tail, "").slice(0, 90)}${tail}` };
  const open = inEditor(h.id);
  await splitOff(scope, h.id, as);
  if (open) {
    const copy = (p: Project) => ({ ...p, ...as });
    useEditor.setState((s) => ({ project: copy(s.project), past: s.past.map(copy), future: s.future.map(copy) }));
    await saveProject(useEditor.getState().project, scope);
    useEditor.getState().say(`${newer.device || "อีกเครื่อง"} แก้โปรเจกต์นี้ไว้ก่อนแล้ว งานบนหน้าจอนี้จึงเก็บแยกเป็นสำเนา`);
  }
  await pull(scope, h.id);
  await push(scope, as.id);
}

const noteInList = (scope: DraftScope, p: CloudProject) => setAccountList(scope, [p, ...accountList(scope).filter((x) => x.id !== p.id)]);

/** sends the files this device has */
async function upload(scope: DraftScope, id: string, missing: string[]) {
  const status = await uploadStatus();
  const userId = useSession.getState().user?.id;
  const assets = new Map(((await heldTimeline(scope, id))?.assets ?? []).map((a) => [a.id, a]));
  const files: { a: MediaAsset; blob: Blob }[] = [];
  for (const m of missing) {
    const a = assets.get(m);
    const blob = a && (await getBlob(m, scope));
    if (a && blob) files.push({ a, blob });
  }
  if (!files.length || !status?.ready || !userId) return;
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
      const url = await uploadToBlob(`${status.prefix}/projects/${userId}/${blobFileName(a.name, a.kind)}`, blob, {
        status,
        clientPayload: { kind: "project" },
        contentType: /^(video|image|audio)\//.test(blob.type) ? blob.type : MIME[a.kind],
        onProgress: (pct) => setBusy(id, "account", ((sent + (blob.size * pct) / 100) / all) * 100),
      });
      await api("/v1/projects/files", { body: { assetId: a.id, url, name: a.name } });
      sent += blob.size;
      room -= blob.size;
    }
    await patchHeld(scope, id, { stay });
    noteInList(scope, (await api<CloudProjectDetail>(`${path(id)}?have=${(await heldProject(scope, id))?.base ?? 0}`)).project);
  } finally {
    setBusy(id, "account", null);
  }
}

/* ---------------- everything ---------------- */

async function wholeList(): Promise<{ items: CloudProject[]; max: number }> {
  let items: CloudProject[] = [];
  for (let cursor: string | null = ""; cursor !== null; ) {
    const p: CloudProjects = await api(`/v1/projects?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    items = [...items, ...p.items.filter((x) => !items.some((y) => y.id === x.id))];
    if (p.nextCursor === null) return { items, max: p.max };
    cursor = p.nextCursor;
  }
  return { items, max: 0 };
}

async function everything(scope: DraftScope) {
  for (const g of await allRows<{ id: string }>(scope, "gone")) {
    await api(path(g.id), { method: "DELETE" });
    await dropRow(scope, "gone", g.id);
  }
  const { items, max } = await wholeList();
  if (scope !== currentDraft()) return;
  setAccountList(scope, items);
  useProjects.setState({ max });
  const open = useEditor.getState().project;
  if (worthKeeping(open)) await keep(open, scope);
  await refreshCards(scope);

  for (const { id } of (await heldProjects(scope)).sort((a, b) => b.changed - a.changed)) {
    if (scope !== currentDraft()) return;
    let h = await heldProject(scope, id);
    if (!h) continue;
    const c = accountList(scope).find((x) => x.id === id);
    // น้อง Edity is at work on this one and needs it as it is; the next round looks again
    const atWork = inEditor(id) && useAIChat.getState().busy;
    if (c && c.version !== h.base) {
      if (h.saveId && c.saveId === h.saveId) await patchHeld(scope, id, { base: c.version });
      else if (atWork) continue;
      else if (isDirty(h)) await split(scope, h, c);
      else await pull(scope, id);
    } else if (!c && h.base) {
      // asked by name before anything is taken away: a list can be a moment old
      const gone = await api(path(id)).then(() => false, (e) => (e instanceof ApiError && e.code === "deleted" ? true : Promise.reject(e)));
      if (gone && !isDirty(h) && !inEditor(id)) await forgetHere(scope, id);
      else if (gone) await patchHeld(scope, id, { base: 0, ...(isDirty(h) ? { synced: undefined } : {}) });
    }
    h = await heldProject(scope, id);
    if (!h) continue;
    const full = h.stay === "plan" && accountList(scope).length >= max;
    if (isDirty(h) && !full && h.stay !== "big") await push(scope, id);
    else if (c && h.keepFiles && c.filesKept < c.files) {
      const d = await api<CloudProjectDetail>(`${path(id)}?have=${h.base}`);
      await upload(scope, id, h.files.filter((f) => !d.files.some((x) => x.assetId === f)));
    }
    await refreshCards(scope);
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

/** puts a project of this device on screen. `still`: it was there already, so the place on the timeline stays */
async function show(scope: DraftScope, id: string, still = false) {
  const data = await heldTimeline(scope, id);
  if (!data) throw new Error("เปิดโปรเจกต์นี้ไม่ได้ ลองอีกครั้ง");
  const { project, missing } = await reviveProject(data);
  if (!(await saveProject(project, scope))) throw new Error("บันทึกร่างในเครื่องไม่ได้ ตรวจพื้นที่ว่างแล้วลองอีกครั้ง");
  const ed = useEditor.getState();
  if (still) useEditor.setState({ project, past: [], future: [], selection: [], gestureBase: null });
  else {
    resetAIMemory();
    clearChat();
    ed.setPlaying(false);
    ed.replaceProject(project);
  }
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
  const kept = signedInScope(scope) && ((await heldProject(scope, id))?.base || accountList(scope).some((c) => c.id === id));
  // written down first: without a line the account hears about it later
  if (kept) await putRow(scope, "gone", id, { id });
  if (inEditor(id)) {
    const p = createProject();
    await saveProject(p, scope);
    useEditor.getState().replaceProject(p);
  }
  await forgetHere(scope, id);
  setAccountList(scope, accountList(scope).filter((c) => c.id !== id));
  await refreshCards(scope);
  if (kept) void syncProjects();
}

/** turns "keep the files too" on or off */
export async function setKeepFiles(id: string, on: boolean) {
  const scope = currentDraft();
  await patchHeld(scope, id, { keepFiles: on, changed: Date.now(), stay: undefined });
  await refreshCards(scope);
  await syncProjects();
}

/* ---------------- footage of another device ---------------- */

async function read(f: ProjectFile, onBytes: (n: number) => void): Promise<Blob> {
  const parts: Blob[] = [];
  let at = 0;
  for (let tries = 0; at < f.bytes; ) {
    try {
      const r = await fetch(f.url, { headers: { range: `bytes=${at}-${Math.min(f.bytes, at + PIECE) - 1}` } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const part = await r.blob();
      // a server that sends the whole file anyway
      if (r.status === 200) return part;
      if (!part.size) throw new Error("empty");
      parts.push(part);
      at += part.size;
      tries = 0;
      onBytes(at);
    } catch (e) {
      if (++tries > 3) throw e;
      await new Promise((done) => setTimeout(done, 1000 * tries));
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
    const d = await api<CloudProjectDetail>(`${path(id)}?have=${h.base}`);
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

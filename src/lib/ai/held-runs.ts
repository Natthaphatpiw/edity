"use client";

/**
 * AI edits that can go on after the page was closed.
 *
 * The browser drives an edit step by step (pipeline-client.ts), so closing the page stops it after the
 * step in progress. What is needed to go on is kept per account in this browser, next to the drafts: the
 * request, the project as it was, the creator's answers, and which job does which step. The answers of the
 * steps themselves stay on the server for a week. Going on means running the same request again under the
 * same run id: the server hands back every step that was paid for, and only the missing ones are done.
 *
 *   newRun()        a request as it starts         keep()      writes it down
 *   heldRuns()      what is waiting on this device, and how each one stands
 *   journalOf()     what api/ai.ts asks and tells while the request runs
 *   forget()        it is finished, or the creator does not want it
 */
import { create } from "zustand";
import { api, newRunId } from "../api/client";
import type { Journal } from "../api/ai";
import type { AIJob, AIJobList } from "../api/types";
import { allRows, blobCache, currentDraft, draftMark, dropRow, getBlob, getRow, putRow, reviveProject, type DraftScope } from "../editor/persist";
import type { Project } from "../editor/types";
import { handOver, handOverOverlays, setAssetPrompt, type Intake } from "../studio/intake";
import type { AITier } from "./contracts";
import type { AIMemory, ClarifyResponse, StyleReference } from "./pipeline-client";

/** as on the server (JOB_KEEP_DAYS); its own answer is used once it has been asked */
export const KEEP_MS = 7 * 86_400_000;

/** the Studio's desk without the files: those are in the project, or kept beside the run */
export type Desk = Omit<Intake, "reference" | "footage" | "pictures" | "overlays" | "manual">;

export interface HeldRun {
  id: string;
  where: "studio" | "editor";
  startedAt: number;
  /** what the chat shows, and what the AI reads */
  display: string;
  prompt: string;
  context?: string;
  selection: string[];
  playhead: number;
  full?: boolean;
  skipClarify?: boolean;
  tier?: AITier;
  freePreview?: boolean;
  reference?: Extract<StyleReference, { kind: "saved" }> | { kind: "file"; duration: number };
  desk?: Desk;
  /** the draft that was saved at the time (draftMark) */
  draft: string | null;
  /** the project as it was when the request was made */
  project: Project;
  /** files handed to Edity to place, by asset id */
  handed: { pictures: string[]; overlays: string[] };
  memory: AIMemory | null;
  /** what the creator answered, by question round */
  answers: Record<string, ClarifyResponse>;
  /** step → job id; "" when it ran inside one request and the id is not known */
  jobs: Record<string, string>;
  /** it stopped, and why */
  stopped?: { reason: "failed" | "credits" | "expired"; message: string };
}
/** files that are not part of the project: the clip whose style is read, and the full footage behind a free preview */
export interface HeldFiles {
  reference?: File;
  footage?: File[];
}

/**
 * going: can go on now · ready: the AI is done, the clip only has to be put together · stopped: it failed or
 * ran out of credits · expired: the server no longer has what was paid for · lost: the clips are not in this
 * browser any more · offline: the server could not be asked
 */
export type RunState = "going" | "ready" | "failed" | "credits" | "expired" | "lost" | "offline";
export interface RunView {
  run: HeldRun;
  state: RunState;
  /** the jobs the server has for it */
  jobs: AIJob[];
}

/** what waits on this device. Pages read it; `refresh` after something changed */
export const useHeldRuns = create<{ views: RunView[]; refresh: () => Promise<RunView[]> }>((set) => ({
  views: [],
  refresh: async () => {
    const views = await heldRuns();
    set({ views });
    return views;
  },
}));

/* ---------------- writing it down ---------------- */

/** where each run is kept: the account it was started in, even if another one signs in meanwhile */
const scopes = new Map<string, DraftScope>();
const scopeOf = (id: string) => scopes.get(id) ?? currentDraft();
let writes: Promise<unknown> = Promise.resolve();

export function newRun(o: Omit<HeldRun, "id" | "startedAt" | "draft" | "answers" | "jobs" | "stopped">): HeldRun {
  const run: HeldRun = { ...o, draft: draftMark(), id: newRunId(), startedAt: Date.now(), answers: {}, jobs: {} };
  scopes.set(run.id, currentDraft());
  return run;
}

/** the same request from the start, under a new id: every step is done and paid for again */
export function freshRun(old: HeldRun): HeldRun {
  const run: HeldRun = { ...old, id: newRunId(), startedAt: Date.now(), answers: {}, jobs: {}, stopped: undefined };
  scopes.set(run.id, scopeOf(old.id));
  return run;
}

/** writes the run as it is now. One write after the other, so an older state never lands last */
export function keep(run: HeldRun): Promise<boolean> {
  const row = structuredClone(run);
  const done = writes.then(() => putRow(scopeOf(run.id), "run", run.id, row)).then(
    () => true,
    () => false,
  );
  writes = done;
  return done;
}

/** the first write: false when this browser cannot keep it (no space, private mode), and then nothing is promised */
export async function keepNew(run: HeldRun, files: HeldFiles): Promise<boolean> {
  try {
    const scope = scopeOf(run.id);
    for (const a of run.project.assets) if (a.source === "upload" && !(await getBlob(a.id))) return false;
    if (files.reference || files.footage?.length) await putRow(scope, "run-files", run.id, files);
    return await keep(run);
  } catch {
    return false;
  }
}

export const filesOf = async (run: HeldRun): Promise<HeldFiles> => (await getRow<HeldFiles>(scopeOf(run.id), "run-files", run.id).catch(() => undefined)) ?? {};

export async function forget(id: string) {
  const scope = scopeOf(id);
  writes = writes.then(() => Promise.all([dropRow(scope, "run", id), dropRow(scope, "run-files", id)])).catch(() => undefined);
  await writes;
  useHeldRuns.setState((s) => ({ views: s.views.filter((v) => v.run.id !== id) }));
}

/** the creator does not want it any more: what still runs for it stops using credits */
export async function discard(v: RunView) {
  await forget(v.run.id);
  for (const j of v.jobs) if (j.status === "queued" || j.status === "running") void api(`/v1/ai/jobs/${encodeURIComponent(j.id)}`, { method: "DELETE", keepalive: true }).catch(() => undefined);
}

/* ---------------- how it stands ---------------- */

/** another tab that works on a run holds this lock; closing the tab lets go of it */
export const lockName = (id: string) => `edity:run:${id}`;
export async function alone<T>(id: string, work: () => Promise<T>): Promise<T | "elsewhere"> {
  if (typeof navigator === "undefined" || !navigator.locks) return work();
  return navigator.locks.request(lockName(id), { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve("elsewhere" as const))) as Promise<T | "elsewhere">;
}

/** the steps after which nothing is usually left to ask the AI */
const LAST = ["review", "review:repair", "revise"];

/** asks the server how a run stands */
export async function look(run: HeldRun): Promise<RunView> {
  const view = (state: RunState, jobs: AIJob[] = []): RunView => ({ run, state, jobs });
  if (run.stopped?.reason === "expired" || Date.now() - run.startedAt > KEEP_MS) return view("expired");
  for (const a of run.project.assets) if (a.source === "upload" && !blobCache.has(a.id) && !(await getBlob(a.id))) return view("lost");
  const jobs: AIJob[] = [];
  try {
    for (let before: string | undefined, first = true; first || before; first = false) {
      const page = await api<AIJobList>(`/v1/ai/jobs?run=${encodeURIComponent(run.id)}&limit=100${before ? `&before=${encodeURIComponent(before)}` : ""}`);
      jobs.push(...page.jobs);
      before = page.nextBefore;
    }
  } catch {
    return view("offline");
  }
  // a step it waited for that the server has forgotten. A hand-off of a clip is free, so it does not count
  if (Object.entries(run.jobs).some(([step, id]) => id && !step.startsWith("upload:") && !jobs.some((j) => j.id === id))) return view("expired", jobs);
  if (run.stopped) return view(run.stopped.reason === "credits" ? "credits" : "failed", jobs);
  return view(jobs[0]?.status === "done" && LAST.includes(jobs[0].step ?? "") ? "ready" : "going", jobs);
}

/** every run kept for this account, newest first; the ones another tab is working on are left out */
export async function heldRuns(): Promise<RunView[]> {
  if (typeof indexedDB === "undefined") return [];
  const scope = currentDraft();
  try {
    const [rows, locks] = await Promise.all([allRows<HeldRun>(scope, "run"), navigator.locks?.query().catch(() => null)]);
    const taken = new Set((locks?.held ?? []).map((l) => l.name));
    const free = rows.filter((r) => r?.id && r.project && !taken.has(lockName(r.id))).sort((a, b) => b.startedAt - a.startedAt);
    free.forEach((r) => scopes.set(r.id, scope));
    const views = await Promise.all(free.map(look));
    return scope === currentDraft() ? views : [];
  } catch {
    return [];
  }
}

/* ---------------- while it runs ---------------- */

/** `known`: what the server said it has, for a request that goes on. `changed`: there is something to write down */
export function journalOf(run: HeldRun, known: AIJob[], changed: () => void): Journal {
  const live = known.filter((j) => j.step && j.status !== "failed");
  const ids = new Map(live.map((j) => [j.step!, j.id]));
  const done = new Set(live.filter((j) => j.status === "done").map((j) => j.step!));
  return {
    runId: run.id,
    projectId: run.project.id,
    job: (step) => ids.get(step) ?? (run.jobs[step] || undefined),
    done: (step) => done.has(step),
    started: (step, id) => {
      if (id) ids.set(step, id);
      run.jobs[step] = id ?? "";
      changed();
    },
  };
}

/** what went wrong, for the creator: the AI provider's own words are English and mean nothing to them */
export function inThai(e: unknown, otherwise = "AI ทำขั้นนี้ไม่สำเร็จ"): string {
  const said = (e as Error | undefined)?.message || String(e ?? "");
  if (/[ก-๙]/.test(said)) return said;
  console.warn("AI edit stopped:", said);
  return otherwise;
}

/* ---------------- giving it back ---------------- */

/** the project of a run with its files, marked the way they were handed over; null when a file is missing */
export async function projectOf(run: HeldRun): Promise<Project | null> {
  const { project, missing } = await reviveProject(run.project);
  if (missing) return null;
  const files = (ids: string[]) => ids.flatMap((id) => blobCache.get(id) ?? []) as File[];
  handOver(files(run.handed.pictures));
  handOverOverlays(files(run.handed.overlays));
  for (const a of project.assets) {
    const blob = blobCache.get(a.id);
    if (blob && a.userPrompt) setAssetPrompt(blob, a.userPrompt);
  }
  return project;
}

/** the Studio's desk as it was filled in, with the files read back from this browser */
export async function intakeOf(run: HeldRun, files: HeldFiles): Promise<Intake | null> {
  if (!run.desk) return null;
  const given = new Set([...run.handed.pictures, ...run.handed.overlays]);
  const read = async (ids: string[]) =>
    (
      await Promise.all(
        ids.map(async (id) => {
          const blob = blobCache.get(id) ?? (await getBlob(id));
          const name = run.project.assets.find((a) => a.id === id)?.name ?? "clip";
          return blob ? [blob instanceof File ? blob : new File([blob], name, { type: blob.type })] : [];
        }),
      )
    ).flat();
  const own = run.project.assets.filter((a) => a.source === "upload" && a.kind === "video" && !given.has(a.id)).map((a) => a.id);
  const footage = files.footage?.length ? files.footage : await read(own);
  if (!footage.length) return null;
  return { ...run.desk, reference: files.reference ?? null, footage, pictures: await read(run.handed.pictures), overlays: await read(run.handed.overlays) };
}

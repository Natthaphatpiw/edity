"use client";

/**
 * The smaller AI tools (a picture, a template, the openings of a clip) after the page was closed.
 *
 * Each request is written down in this browser, next to the drafts of the account, before it is sent. It
 * runs here and not in a component, so closing its window does not stop it. When the page itself is closed,
 * opening the tool again goes on with the same run id: the server hands back what was paid for (kept for a
 * week) and nothing is charged twice. A whole edit works the same way, see held-runs.ts.
 *
 *   heldTool(name, work)   one tool; `work` asks the AI and puts the answer where it belongs
 *   hear()                 what is said in a clip, paid for once per clip
 *   putMade(), getMade()   answers that wait until the creator does something with them
 */
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { aiStatus, resultExpired, type Journal } from "../api/ai";
import { api, ApiError, getToken, needsSignIn, newRunId, outOfCredits } from "../api/client";
import { useSession } from "../api/session";
import type { AIJob, AIJobList } from "../api/types";
import { allRows, currentDraft, dropRow, getRow, putRow, type DraftScope } from "../editor/persist";
import type { MediaAsset } from "../editor/types";
import type { Line } from "../clips/openings";
import { alone, inThai, KEEP_MS, lockName } from "./held-runs";
import { readSpeech } from "./pipeline-client";

/**
 * failed: it cost nothing · credits: none left · expired: the server no longer has what was paid for, so
 * doing it again costs again · offline: the server could not be asked · signin: the session has ended
 */
export type Trouble = "failed" | "credits" | "expired" | "offline" | "signin";

interface Held<A> {
  slot: string;
  run: string;
  at: number;
  ask: A;
  /** step → job id; "" when it ran inside one request and the id is not known */
  jobs: Record<string, string>;
  /** it stopped and the creator saw why: it does not start by itself again */
  stopped?: { state: Trouble; message: string };
}

export interface Going<A = unknown> {
  ask: A;
  since: number;
  /** it was asked for before the page was closed */
  resumed: boolean;
  /** it is written down: the page may be closed */
  kept: boolean;
  label?: string;
  pct?: number;
}
export interface Stopped<A = unknown> {
  ask: A;
  state: Trouble;
  message: string;
  resumed: boolean;
}
/** what a tool's work gets */
export interface Turn {
  /** the request's id. What it makes is named after it, so that finished twice it is still one thing */
  id: string;
  signal: AbortSignal;
  /** the request it is paid under; missing when this server or browser cannot keep it */
  log?: Journal;
  say: (label: string, pct: number) => void;
}
/** the place the answer belongs to is not open (another project): it waits until it is */
export class NotHere extends Error {}

interface Slots {
  going: Record<string, Going<never> | undefined>;
  stopped: Record<string, Stopped<never> | undefined>;
  done: Record<string, { value: unknown } | undefined>;
}
const useSlots = create<Slots>(() => ({ going: {}, stopped: {}, done: {} }));
const set = (part: keyof Slots, slot: string, value: unknown) => useSlots.setState((s) => ({ [part]: { ...s[part], [slot]: value } }) as Partial<Slots>);

const expired = () => new ApiError(410, "ผลงานนี้เก็บไว้ครบ 7 วันแล้ว", "expired");
const tooOld = (h: { at: number }) => Date.now() - h.at > KEEP_MS;
/** the server may have something of it */
const wasSent = (h: { jobs: Record<string, string> }) => Object.keys(h.jobs).length > 0;

/* ---------------- the server's side ---------------- */

const jobsOf = async (run: string) => (await api<AIJobList>(`/v1/ai/jobs?run=${encodeURIComponent(run)}&limit=100`)).jobs;

/** nobody wants it any more: what still runs for it stops, and is not charged */
async function letGo(run: string, again = true): Promise<void> {
  if (!getToken()) return;
  const jobs = await jobsOf(run).catch(() => []);
  for (const j of jobs) if (j.status === "queued" || j.status === "running") void api(`/v1/ai/jobs/${encodeURIComponent(j.id)}`, { method: "DELETE" }).catch(() => undefined);
  // stopped right after it was sent: the server may not have written it down yet
  if (!jobs.length && again) setTimeout(() => void letGo(run, false), 2_000);
}

/** what api/ai.ts asks and tells. `known`: the jobs the server has; one it waited for and does not have any more ends it */
function logOf(h: { run: string; jobs: Record<string, string> }, known: AIJob[], changed: () => void): Journal {
  for (const [step, id] of Object.entries(h.jobs)) if (id && !step.startsWith("upload:") && !known.some((j) => j.id === id)) throw expired();
  const alive = known.filter((j) => j.step && j.status !== "failed");
  const ids = new Map(alive.map((j) => [j.step!, j.id]));
  const done = new Set(alive.filter((j) => j.status === "done").map((j) => j.step!));
  return {
    runId: h.run,
    job: (step) => ids.get(step) ?? (h.jobs[step] || undefined),
    done: (step) => done.has(step),
    started: (step, id) => {
      if (id) ids.set(step, id);
      h.jobs[step] = id ?? "";
      changed();
    },
  };
}

/** whether the server can keep a request for this account */
async function keeps(fresh = false) {
  const s = await aiStatus(fresh);
  return s.configured && !!s.resume && !!getToken() && typeof indexedDB !== "undefined";
}

/* ---------------- one tool ---------------- */

const live = new Map<string, { run: string; ctl: AbortController }>();

/** `question`: the part of a request the AI answers; the rest (where the answer goes) may change when it is tried again */
export function heldTool<A, R = void>(name: string, work: (ask: A, t: Turn) => Promise<R>, question: (ask: A) => unknown = (ask) => ask) {
  // the account is part of it: the next one on this computer does not see what the last one asked for
  const slotOf = (id?: string) => `${currentDraft().key}|${name}${id ? `:${id}` : ""}`;
  const drop = (scope: DraftScope, h: Held<A>) => dropRow(scope, "tool", h.run).catch(() => undefined);

  /** the requests of one slot that no other tab is working on, oldest first */
  async function waiting(scope: DraftScope, slot: string): Promise<Held<A>[]> {
    if (typeof indexedDB === "undefined") return [];
    const [rows, locks] = await Promise.all([allRows<Held<A>>(scope, "tool"), navigator.locks?.query().catch(() => null)]).catch(() => [[], null] as const);
    const taken = new Set((locks?.held ?? []).map((l) => l.name));
    return rows.filter((h) => h.slot === slot && !taken.has(lockName(h.run))).sort((a, b) => a.at - b.at);
  }

  /** the request behind what `stopped` shows */
  const held = new Map<string, Held<A>>();

  async function go(h: Held<A>, resumed: boolean): Promise<Trouble | undefined> {
    const { slot } = h;
    const scope = currentDraft();
    const ctl = new AbortController();
    live.set(slot, { run: h.run, ctl });
    const going = (patch: Partial<Going<A>>) => live.get(slot)?.ctl === ctl && set("going", slot, { ...useSlots.getState().going[slot], ...patch });
    set("stopped", slot, undefined);
    set("going", slot, { ask: h.ask, since: Date.now(), resumed, kept: resumed } satisfies Going<A>);
    let kept = resumed;
    const save = () => (kept && !ctl.signal.aborted ? putRow(scope, "tool", h.run, structuredClone(h)).then(() => true, () => false) : Promise.resolve(false));
    try {
      const r = await alone(h.run, async () => {
        const can = await keeps(resumed);
        // without its record the server would do, and charge, all of it again
        if (resumed && !can) throw new ApiError(0, "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
        if (resumed && tooOld(h)) throw expired();
        const log = can ? logOf(h, resumed ? await jobsOf(h.run) : [], () => void save()) : undefined;
        h.stopped = undefined;
        kept = can;
        kept = await save();
        going({ kept });
        return { value: await work(h.ask, { id: h.run, signal: ctl.signal, log, say: (label, pct) => going({ label, pct }) }) };
      });
      // another tab is at it
      if (r === "elsewhere") return undefined;
      await drop(scope, h);
      if (!ctl.signal.aborted) set("done", slot, r);
      return undefined;
    } catch (e) {
      if (ctl.signal.aborted || e instanceof NotHere) return undefined;
      const state: Trouble = resultExpired(e) ? "expired" : outOfCredits(e) ? "credits" : needsSignIn(e) ? "signin" : e instanceof ApiError && e.status === 0 ? "offline" : "failed";
      const message = inThai(e);
      // signing in again or a lost connection is no reason to ask: it simply goes on next time
      if (state !== "offline" && state !== "signin") h.stopped = { state, message };
      // it cost nothing and the creator sees why: the next visit does not start with it
      await (state === "failed" ? drop(scope, h) : save());
      held.set(slot, h);
      set("stopped", slot, { ask: h.ask, state, message, resumed } satisfies Stopped<A>);
      return state;
    } finally {
      if (live.get(slot)?.ctl === ctl) {
        live.delete(slot);
        set("going", slot, undefined);
      }
      if (getToken()) void useSession.getState().refreshCredits();
    }
  }

  return {
    /** a new request; says what went wrong. One that failed before on the same question is tried again under its own id, in case the server has the answer after all */
    async begin(ask: A, id?: string): Promise<Trouble | undefined> {
      const slot = slotOf(id);
      if (live.has(slot)) return undefined;
      const old = held.get(slot);
      held.delete(slot);
      if (old && old.stopped?.state !== "expired" && !tooOld(old) && JSON.stringify(question(old.ask)) === JSON.stringify(question(ask))) return go({ ...old, ask }, wasSent(old));
      // another question instead: nobody waits for the old one any more
      if (old) void drop(currentDraft(), old).then(() => letGo(old.run));
      return go({ slot, run: newRunId(), at: Date.now(), ask, jobs: {} }, false);
    },
    /** the tool was opened: what was under way goes on, what stopped is shown. Says whether there was any */
    async open(id?: string): Promise<boolean> {
      const slot = slotOf(id);
      if (!getToken() || live.has(slot)) return false;
      const rows = await waiting(currentDraft(), slot);
      const stopped = rows.filter((h) => h.stopped).at(-1);
      void (async () => {
        for (const h of rows) {
          if (live.has(slot)) return;
          if (h.stopped && h !== stopped) void drop(currentDraft(), h);
          else if (!h.stopped) await go(h, true);
        }
        if (stopped?.stopped && !live.has(slot) && !useSlots.getState().stopped[slot]) {
          held.set(slot, stopped);
          set("stopped", slot, { ask: stopped.ask, ...stopped.stopped, resumed: true } satisfies Stopped<A>);
        }
      })();
      return rows.length > 0;
    },
    /** the creator wants what stopped after all. After it expired this is a new request, paid for again */
    async again(id?: string): Promise<Trouble | undefined> {
      const slot = slotOf(id);
      const old = held.get(slot);
      if (!old || live.has(slot)) return undefined;
      held.delete(slot);
      if (old.stopped?.state !== "expired" && !tooOld(old)) return go(old, wasSent(old));
      void drop(currentDraft(), old);
      return go({ slot, run: newRunId(), at: Date.now(), ask: old.ask, jobs: {} }, false);
    },
    /** stops what is under way, or puts away what stopped */
    giveUp(id?: string) {
      const slot = slotOf(id);
      const now = live.get(slot);
      const old = held.get(slot);
      held.delete(slot);
      now?.ctl.abort();
      live.delete(slot);
      set("going", slot, undefined);
      set("stopped", slot, undefined);
      for (const run of [now?.run, old?.run]) if (run) void dropRow(currentDraft(), "tool", run).catch(() => undefined).then(() => letGo(run));
    },
    useGoing: (id?: string) => useSlots((s) => s.going[slotOf(id)]) as Going<A> | undefined,
    useStopped: (id?: string) => useSlots((s) => s.stopped[slotOf(id)]) as Stopped<A> | undefined,
    /** hands over what came out, also when that was before this component was there */
    useResult(take: (value: R) => void, id?: string) {
      const latest = useRef(take);
      useEffect(() => {
        latest.current = take;
      });
      const slot = slotOf(id);
      useEffect(() => {
        const look = () => {
          const d = useSlots.getState().done[slot];
          if (!d) return;
          set("done", slot, undefined);
          latest.current(d.value as R);
        };
        look();
        return useSlots.subscribe(look);
      }, [slot]);
    },
  };
}

/* ---------------- answers that wait ---------------- */

export const putMade = (id: string, value: unknown) => putRow(currentDraft(), "made", id, value).then(() => true, () => false);
export const getMade = <T,>(id: string): Promise<T | undefined> => (typeof indexedDB === "undefined" ? Promise.resolve(undefined) : getRow<T>(currentDraft(), "made", id).catch(() => undefined));
export const dropMade = (id: string) => dropRow(currentDraft(), "made", id).catch(() => undefined);

/* ---------------- what is said in a clip ---------------- */

interface Heard {
  id: string;
  run: string;
  at: number;
  jobs: Record<string, string>;
  lines?: Line[];
}
/** clips whose words are kept */
const HEARD = 40;

/** the same file is the same clip, whatever it is called now */
export async function fileKey(file: Blob): Promise<string> {
  const head = await crypto.subtle.digest("SHA-256", await file.slice(0, 1 << 20).arrayBuffer());
  return `${file.size}-${[...new Uint8Array(head).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** what is said in a clip. Asked for again, also after the page was closed, it costs nothing more */
export async function hear(key: string, open: () => Promise<MediaAsset>, signal: AbortSignal): Promise<Line[]> {
  const id = `speech:${key}`;
  const scope = currentDraft();
  const old = await getMade<Heard>(id);
  if (old?.lines) return old.lines;
  const can = await keeps();
  const goesOn = can && !!old && !tooOld(old);
  const h: Heard = goesOn ? old : { id, run: newRunId(), at: Date.now(), jobs: {} };
  const save = () => putRow(scope, "made", id, structuredClone(h)).catch(() => undefined);
  try {
    const log = can ? logOf(h, goesOn ? await jobsOf(h.run) : [], () => void save()) : undefined;
    h.lines = (await readSpeech(await open(), { signal, log })).map((l) => ({ from: l.start, to: l.end, text: l.text }));
  } catch (e) {
    // it has to be paid for again: the next time starts from nothing
    if (resultExpired(e)) await dropMade(id);
    throw e;
  }
  await save();
  // room for new ones: the oldest words, and filmed openings nobody came back for (clips/HooksTool.tsx)
  const all = (await allRows<{ id?: string; at: number }>(scope, "made").catch(() => [])).filter((r) => r?.id);
  const words = all.filter((r) => r.id!.startsWith("speech:")).sort((x, y) => y.at - x.at);
  for (const r of [...words.slice(HEARD), ...all.filter((r) => r.id!.startsWith("take") && tooOld(r))]) void dropRow(scope, "made", r.id!).catch(() => undefined);
  return h.lines;
}

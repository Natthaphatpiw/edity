"use client";

/**
 * Runs AI work on the backend, queued when the backend has the queue on.
 *
 * - queue on (GET /v1/ai/status → `queue: true`): POST /v1/ai/jobs answers at once with a job
 *   id and Upstash runs the stage; this polls GET /v1/ai/jobs/:id until it is done. No request
 *   stays open while Gemini works, so nothing hits the server's time limit.
 * - queue off, the job too big for the queue, the queue refusing it, or QStash never picking the
 *   job up (e.g. a wrong signing key on the server): the stage runs as one direct request,
 *   exactly as before.
 * Callers get the same result (or a thrown ApiError) either way.
 *
 * Inside an edit (a journal is set, see lib/ai/held-runs.ts) each call also names its step. The
 * server does and charges a step of a run once and keeps its answer for a week, so an edit that was
 * cut short is simply run again: the steps that were paid for come back at no cost.
 */
import { api, ApiError, quietly } from "./client";
import type { AITier } from "@/lib/ai/contracts";
import type { TierTypicalCredits } from "./types";

export interface AIStatus {
  configured: boolean;
  providers?: { gemini: boolean; openai: boolean };
  defaultTier?: AITier;
  models: Record<string, string>;
  /** stages go through POST /v1/ai/jobs */
  queue?: boolean;
  /** bigger requests run directly */
  queueMaxBytes?: number;
  /** calls may name their step, and an edit can go on after the page was closed */
  resume?: boolean;
  /** the image tool: free search always; AI pictures per provider that has a key */
  images?: { search: boolean; gemini: boolean; openai: boolean };
  /** review policy (flat for default tier, plus per-tier breakdown) */
  review?: "auto" | "always";
  reviewByTier?: Record<AITier, "auto" | "always">;
  /** free credits for a new account, and what typical work costs (for "about N credits" hints) */
  credits?: {
    signupBonus: number;
    pricingStage?: 1 | 2 | 3;
    proDiscountPct?: number;
    typical: {
      clip: number;
      clipWithReference: number;
      revise: number;
      image: number;
      template: number;
      tiers?: Record<AITier, TierTypicalCredits>;
      pictures?: { base: number; each: number; max: number };
      overlays?: { base: number; each: number; max: number };
    };
  };
}

let statusCache: Promise<AIStatus> | null = null;
export function aiStatus(refresh = false): Promise<AIStatus> {
  if (!statusCache || refresh) statusCache = api<AIStatus>("/v1/ai/status").catch(() => ({ configured: false, models: {} }));
  return statusCache;
}

type Job = { id: string; status: "queued" | "running" | "done" | "failed"; createdAt?: string; result?: unknown; error?: string; errorStatus?: number };

/** what the edit in progress has asked for so far. Set by chat-store for as long as one request runs */
export interface Journal {
  runId: string;
  projectId?: string;
  /** the job of a step that was started before, if its id is known */
  job(step: string): string | undefined;
  /** a step whose answer is waiting on the server */
  done(step: string): boolean;
  /** a step was started; `id` is missing when it runs inside one request */
  started(step: string, id?: string): void;
}
let journal: Journal | null = null;
export const setJournal = (j: Journal | null) => {
  journal = j;
};
/** the answer to this step is on the server already: no need to prepare what it would be asked */
export const hasResult = (step: string) => !!journal?.done(step);

/** no answer from the server at all */
const noConnection = (e: unknown) => e instanceof ApiError && e.status === 0;
/**
 * The connection was lost inside an edit that is kept. A stand-in cut would throw away the steps that were
 * paid for; trying again later picks them up.
 */
export const waitsForConnection = (e: unknown) => !!journal && noConnection(e);

/** the server no longer has an answer that was paid for. Doing the step again costs credits again, so the creator decides */
export const resultExpired = (e: unknown) => e instanceof ApiError && e.code === "expired";
const expired = () => new ApiError(410, "ผลงานนี้เก็บไว้ครบ 7 วันแล้ว", "expired");

const aborted = () => new DOMException("ยกเลิกแล้ว", "AbortError");
function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), reject(aborted())), { once: true });
  });
}

/** a queued job longer than this is treated as lost (the slowest stages take a few minutes) */
const JOB_LIMIT_MS = 20 * 60_000;
/** QStash starts a job within seconds; one still waiting after this was never delivered */
const PICKUP_MS = 45_000;
/** after a job was never picked up, skip the queue for a while instead of waiting again each stage */
const QUEUE_PAUSE_MS = 5 * 60_000;
let queuePausedUntil = 0;

/** QStash never started the job: run the stage directly instead */
class NotPickedUp extends Error {}

async function untilDone<T>(id: string, signal?: AbortSignal): Promise<T> {
  const started = Date.now();
  let delay = 800;
  let misses = 0;
  try {
    for (;;) {
      await wait(delay, signal);
      delay = Math.min(3000, delay + 400);
      let job: Job;
      try {
        job = await api<Job>(`/v1/ai/jobs/${encodeURIComponent(id)}`, { signal });
        misses = 0;
      } catch (e) {
        // a dropped connection or a hiccup on the server: the job itself keeps running
        if (e instanceof ApiError && (e.status === 0 || e.status >= 500) && ++misses < 6) continue;
        throw e;
      }
      if (job.status === "done") return job.result as T;
      if (job.status === "failed") throw new ApiError(job.errorStatus ?? 502, job.error || "งาน AI ไม่สำเร็จ ลองใหม่อีกครั้ง");
      if (job.status === "queued" && Date.now() - started > PICKUP_MS) {
        quietly(api(`/v1/ai/jobs/${encodeURIComponent(id)}`, { method: "DELETE" }));
        throw new NotPickedUp();
      }
      if (Date.now() - started > JOB_LIMIT_MS) throw new ApiError(504, "งาน AI ใช้เวลานานผิดปกติ ลองใหม่อีกครั้ง");
    }
  } catch (e) {
    // nobody waits for the result any more: stop the job so it stops using Gemini
    if (signal?.aborted) quietly(api(`/v1/ai/jobs/${encodeURIComponent(id)}`, { method: "DELETE" }));
    throw e;
  }
}

/**
 * The answer of a step that was started before the page was closed: waits for it when it is still
 * being worked on. Null when there is none to be had (it failed, or is older than `maxAgeMs`), so
 * the step has to be done again; a failed step cost nothing. `gone` says what a job the server no
 * longer knows means: "expired" throws, "redo" is for steps that cost nothing.
 */
export async function earlierResult<T>(
  step: string,
  o: { gone: "expired" | "redo"; maxAgeMs?: number; signal?: AbortSignal; log?: Journal | null },
): Promise<{ result: T; at: number } | null> {
  const log = o.log === undefined ? journal : o.log;
  const id = log?.job(step);
  if (!id) return null;
  let job: Job;
  try {
    job = await api<Job>(`/v1/ai/jobs/${encodeURIComponent(id)}`, { signal: o.signal });
  } catch (e) {
    if (!(e instanceof ApiError) || (e.status !== 404 && e.status < 500)) throw e;
    if (e.status === 404 && o.gone === "expired") throw expired();
    return null;
  }
  try {
    const at = job.createdAt ? Date.parse(job.createdAt) : Date.now();
    if (job.status === "failed" || (o.maxAgeMs && Date.now() - at > o.maxAgeMs)) return null;
    return { result: job.status === "done" ? (job.result as T) : await untilDone<T>(id, o.signal), at };
  } catch (e) {
    if (e instanceof NotPickedUp || (e instanceof ApiError && e.status >= 500)) return null;
    throw e;
  }
}

/** names a call within its request, for the server to find it again */
const placeHeaders = (log: Journal, step: string) => ({ "x-edity-run": log.runId, "x-edity-step": step, ...(log.projectId ? { "x-edity-project": log.projectId } : {}) });

/**
 * One AI call that keeps its request open until the answer is there (a stage without the queue, a picture,
 * the openings of a clip). Inside a request that is kept it is done and charged once: when it is under way
 * already, this waits for that one.
 */
export async function askDirect<T>(path: string, body: Record<string, unknown>, step: string, log: Journal | null, signal?: AbortSignal): Promise<T> {
  // an API without `resume` does not know the headers, and the browser would refuse the call
  if (!log || !(await aiStatus()).resume) return api<T>(path, { body, signal, ...(log ? { headers: { "x-edity-run": log.runId } } : {}) });
  log.started(step);
  for (let again = false; ; again = true) {
    try {
      return await api<T>(path, { body, signal, headers: placeHeaders(log, step) });
    } catch (e) {
      // asked for before the page was closed, and still being worked on
      const id = e instanceof ApiError && e.code === "running" ? e.id : undefined;
      if (!id || again) throw e;
      log.started(step, id);
      const earlier = await earlierResult<T>(step, { gone: "redo", signal, log });
      if (earlier) return earlier.result;
    }
  }
}

/**
 * Runs `kind` (a stage such as "plan", or "upload" for a clip staged in Blob) and returns its
 * response body. `step` is the name of this call within the edit (default: the stage's own name);
 * `of` is the request it belongs to (default: the edit in progress).
 */
export async function runAI<T>(kind: string, body: Record<string, unknown>, signal?: AbortSignal, step = kind, of: Journal | null = journal): Promise<T> {
  const status = await aiStatus();
  const log = status.resume ? of : null;
  if (log) {
    const earlier = await earlierResult<T>(step, { gone: kind === "upload" ? "redo" : "expired", signal, log });
    if (earlier) return earlier.result;
  }
  if (status.queue && Date.now() > queuePausedUntil && new Blob([JSON.stringify(body)]).size < (status.queueMaxBytes ?? 600_000) - 1024) {
    let id: string | null = null;
    try {
      id = (
        await api<{ id: string }>("/v1/ai/jobs", {
          body: { kind, body, ...(log ? { step, projectId: log.projectId } : {}) },
          signal,
          ...(of ? { headers: { "x-edity-run": of.runId } } : {}),
        })
      ).id;
      log?.started(step, id);
    } catch (e) {
      // 503: the queue is off or QStash refused the job; 413: too big for it. Both run directly.
      if (!(e instanceof ApiError && (e.status === 503 || e.status === 413))) throw e;
      if (e.status === 503) statusCache = null;
    }
    if (id) {
      try {
        return await untilDone<T>(id, signal);
      } catch (e) {
        if (!(e instanceof NotPickedUp)) throw e;
        console.warn("[ai] the queue did not start the job; running directly");
        queuePausedUntil = Date.now() + QUEUE_PAUSE_MS;
      }
    }
  }
  return askDirect<T>(`/v1/ai/${kind}`, body, step, of, signal);
}

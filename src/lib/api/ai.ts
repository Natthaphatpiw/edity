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

type Job = { id: string; status: "queued" | "running" | "done" | "failed"; result?: unknown; error?: string; errorStatus?: number };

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
 * Runs `kind` (a stage such as "plan", or "upload" for a clip staged in Blob) and returns its
 * response body.
 */
export async function runAI<T>(kind: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const status = await aiStatus();
  if (status.queue && Date.now() > queuePausedUntil && new Blob([JSON.stringify(body)]).size < (status.queueMaxBytes ?? 600_000) - 1024) {
    let id: string | null = null;
    try {
      id = (await api<{ id: string }>("/v1/ai/jobs", { body: { kind, body }, signal })).id;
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
  return api<T>(`/v1/ai/${kind}`, { body, signal });
}

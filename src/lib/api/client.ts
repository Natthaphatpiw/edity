"use client";

/**
 * Thin client for edity_backend. Every server call in the web app goes through here,
 * so the base URL and the session header live in one place.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787").replace(/\/+$/, "");

const TOKEN_KEY = "edity:token";
/** fired on window when the server rejects the stored token */
export const SIGNED_OUT_EVENT = "edity:signed-out";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode */
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** the server's reason: "signin" (sign in first), "credits" (none left) or "suspended" */
    public code?: string,
    /** what the answer is about, when the server names it: the job that does this already */
    public id?: string,
    /** the whole answer, for an error that carries more than words (the newer version of a project) */
    public body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** the AI needs a signed-in user: this error means "send them to sign in" */
export const needsSignIn = (e: unknown) => e instanceof ApiError && (e.code === "signin" || e.status === 401);
/** no credits left for AI work: retrying or falling back won't help, topping up will */
export const outOfCredits = (e: unknown) => e instanceof ApiError && (e.code === "credits" || (e.status === 402 && e.code !== "plan"));
/** the account's plan does not include this, or its limit is reached */
export const needsPlan = (e: unknown) => e instanceof ApiError && e.code === "plan";
/** the account may not use the AI (suspended) */
export const aiBlocked = (e: unknown) => e instanceof ApiError && e.code === "suspended";

/** where to send someone to sign in, coming back to `next` (a path on this site) afterwards */
export const signInHref = (next?: string) => (next && next.startsWith("/") && !next.startsWith("//") ? `/auth/sign-in?redirectTo=${encodeURIComponent(next)}` : "/auth/sign-in");

/**
 * The edit in progress. Every AI call made while it is set carries it (X-Edity-Run), so the
 * server books the many calls of one clip as one line of credit history.
 */
let run: string | null = null;
export const newRunId = () => `run_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
export const setRun = (id: string | null) => {
  run = id;
};

type Opts = { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal; headers?: Record<string, string>; /** goes on after the page is closed (64 KB at most) */ keepalive?: boolean };

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { ...opts.headers };
  if (token) headers.authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  // a request that is its own (a picture drawn while an edit runs) brings its own id
  if (run && path.startsWith("/v1/ai/")) headers["x-edity-run"] ??= run;
  let r: Response;
  try {
    r = await fetch(API_URL + path, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET"),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: opts.signal,
      keepalive: opts.keepalive,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
  }
  const j = (await r.json().catch(() => ({}))) as { error?: string; code?: string; id?: string };
  // the stored session is no longer valid (signed out elsewhere, or expired): forget it everywhere
  if (r.status === 401 && token && getToken() === token) {
    setToken(null);
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }
  // Vercel answers an oversized body (over 4.5 MB) with its own non-JSON 413 page
  if (!r.ok) throw new ApiError(r.status, j.error || (r.status === 413 ? "ไฟล์ใหญ่เกินที่เซิร์ฟเวอร์รับได้" : `เกิดข้อผิดพลาด (HTTP ${r.status})`), j.code, j.id, j);
  return j as T;
}

/** fire-and-forget calls (memory logging): never block or break the UI */
export function quietly(p: Promise<unknown>) {
  p.catch(() => undefined);
}

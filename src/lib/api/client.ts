"use client";

/**
 * Thin client for edity_backend. Every server call in the web app goes through here,
 * so the base URL and the session header live in one place.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787").replace(/\/+$/, "");

const TOKEN_KEY = "edity:token";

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
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Opts = { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal };

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  let r: Response;
  try {
    r = await fetch(API_URL + path, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET"),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจว่า backend เปิดอยู่");
  }
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  // Vercel answers an oversized body (over 4.5 MB) with its own non-JSON 413 page
  if (!r.ok) throw new ApiError(r.status, j.error || (r.status === 413 ? "ไฟล์ใหญ่เกินที่เซิร์ฟเวอร์รับได้" : `เกิดข้อผิดพลาด (HTTP ${r.status})`));
  return j as T;
}

/** fire-and-forget calls (memory logging): never block or break the UI */
export function quietly(p: Promise<unknown>) {
  p.catch(() => undefined);
}

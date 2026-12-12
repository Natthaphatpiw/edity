"use client";

/**
 * Counts visits for the admin console (POST /v1/events on the backend).
 *
 * What is sent: the kind of event, the page path without its query, and a random visitor id kept in
 * this browser (not linked to a person unless they are signed in). No IP, user agent or referrer is
 * stored. Browsers that ask not to be tracked (Do Not Track, Global Privacy Control) send nothing,
 * and the admin pages are not counted.
 */
import { API_URL, getToken } from "@/lib/api/client";
import type { SiteEventKind } from "@/lib/api/types";

const KEY = "edity:visitor";

function visitorId(): string | null {
  try {
    let v = localStorage.getItem(KEY);
    if (!v) {
      v = `v_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
      localStorage.setItem(KEY, v);
    }
    return v;
  } catch {
    return null;
  }
}

function optedOut() {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.doNotTrack === "1" || n.globalPrivacyControl === true;
}

/** the last event sent: the same one again within a moment is one event (a re-run effect, a double click) */
let last = { key: "", at: 0 };

export function track(kind: SiteEventKind, path?: string) {
  if (typeof window === "undefined" || optedOut()) return;
  const p = (path ?? window.location.pathname).split(/[?#]/)[0];
  if (p === "/admin" || p.startsWith("/admin/")) return;
  const key = `${kind} ${p}`;
  const now = Date.now();
  if (key === last.key && now - last.at < 2000) return;
  last = { key, at: now };
  const visitor = visitorId();
  if (!visitor) return;
  const token = getToken();
  void fetch(`${API_URL}/v1/events`, {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ kind, path: p, visitor }),
  }).catch(() => undefined);
}

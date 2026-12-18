/** What a link looks like where it is pasted (a Facebook group, LINE): the name, a line about it and a picture. Server only. */
import { cache } from "react";
import type { Metadata } from "next";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787").replace(/\/+$/, "");

/** once per request; null = not there for a stranger, or the API is slow (the page itself asks again in the browser) */
export const readPublic = cache(async <T>(path: string): Promise<T | null> => {
  try {
    const res = await fetch(`${API}${path}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}) as <T>(path: string) => Promise<T | null>;

/** one line of plain words, cut where a preview would cut it anyway */
const line = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > 180 ? `${t.slice(0, 179).trimEnd()}…` : t;
};

export function shareTags(x: { path: string; title: string; description: string; picture?: string; /** a sample is not for search engines */ hidden?: boolean }): Metadata {
  const description = line(x.description);
  const picture = x.picture && URL.canParse(x.picture) && /^https?:/.test(x.picture) ? x.picture : null;
  return {
    title: x.title,
    description,
    alternates: { canonical: x.path },
    robots: x.hidden ? { index: false } : undefined,
    openGraph: { type: "website", title: x.title, description, url: x.path, images: [picture ?? "/brand/og-edity-v2.jpg"] },
    twitter: { card: "summary_large_image", title: x.title, description, ...(picture ? { images: [picture] } : {}) },
  };
}

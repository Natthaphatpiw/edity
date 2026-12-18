"use client";

/**
 * The online sound library: music and sound effects Edity keeps in its own store (public
 * domain files, see /v1/sounds), on top of the small set built into the app.
 * The AI planner and templates only ever use the built-in set; this one is for people editing.
 */
import { useEffect } from "react";
import { usePages } from "@/lib/api/pages";
import type { Sound, SoundKind } from "@/lib/api/types";
import { findLibraryItem, type LibraryItem } from "./catalog";

/** everything fetched so far, so a row dragged onto the timeline can be found by id */
const known = new Map<string, LibraryItem>();

export const soundToItem = (s: Sound): LibraryItem => ({
  id: s.id,
  kind: s.kind,
  label: s.label,
  url: s.url,
  duration: s.duration,
  use: s.tags.join(" "),
  tags: s.tags,
});

/** one page after the other of what matches; the search is the server's, since a page is not the library */
export function useSounds(kind: SoundKind, q: string, category: string) {
  const ask = new URLSearchParams({ kind, ...(q ? { q } : {}), ...(category ? { category } : {}) });
  const list = usePages<Sound, { categories?: string[] }>(`/v1/sounds?${ask}`, [], 40);
  const items = list.data?.items;
  useEffect(() => {
    for (const s of items ?? []) known.set(s.id, soundToItem(s));
  }, [items]);
  return list;
}

/** a built-in sound or one from the online library */
export const findAnyLibraryItem = (id: string): LibraryItem | undefined => findLibraryItem(id) ?? known.get(id);

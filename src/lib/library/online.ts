"use client";

/**
 * The online sound library: music and sound effects Edity keeps in its own store (public
 * domain files, see /v1/sounds), on top of the small set built into the app.
 * The AI planner and templates only ever use the built-in set; this one is for people editing.
 */
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { Paged, Sound, SoundKind } from "@/lib/api/types";
import { findLibraryItem, type LibraryItem } from "./catalog";

/** everything fetched so far, so a row dragged onto the timeline can be found by id */
const known = new Map<string, LibraryItem>();
const requests = new Map<SoundKind, Promise<Sound[]>>();

export const soundToItem = (s: Sound): LibraryItem => ({
  id: s.id,
  kind: s.kind,
  label: s.label,
  url: s.url,
  duration: s.duration,
  use: s.tags.join(" "),
  tags: s.tags,
});

function load(kind: SoundKind): Promise<Sound[]> {
  let p = requests.get(kind);
  if (!p) {
    p = api<Paged<Sound>>(`/v1/sounds?kind=${kind}`).then((r) => {
      for (const s of r.items) known.set(s.id, soundToItem(s));
      return r.items;
    });
    requests.set(kind, p);
    // a failed request is not remembered, so opening the tab again retries
    p.catch(() => requests.delete(kind));
  }
  return p;
}

/** `sounds` is null while the first request is in flight */
export function useSounds(kind: SoundKind) {
  const [state, setState] = useState<{ kind: SoundKind; sounds: Sound[] | null; failed: boolean }>({ kind, sounds: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    load(kind).then(
      (sounds) => live && setState({ kind, sounds, failed: false }),
      () => live && setState({ kind, sounds: null, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [kind, attempt]);
  const current = state.kind === kind ? state : { sounds: null, failed: false };
  return { sounds: current.sounds, failed: current.failed, retry: () => setAttempt((n) => n + 1) };
}

/** a built-in sound or one from the online library */
export const findAnyLibraryItem = (id: string): LibraryItem | undefined => findLibraryItem(id) ?? known.get(id);

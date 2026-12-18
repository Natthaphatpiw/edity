"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./client";
import type { PageInfo } from "./types";

type Row = { id: string };
type Page<T, X> = PageInfo & { items: T[] } & X;
type Slot<T, X> = { key: string | null; data: Page<T, X> | null; error: string | null };

/** rows per page where a screen has no reason to want another number */
export const PAGE = 24;

/** the rows of `next` that are not in `rows` yet: a row that moved up while somebody read on can come a second time */
export const fresh = <T extends Row>(rows: T[], next: T[]) => {
  const have = new Set(rows.map((r) => r.id));
  return next.filter((r) => !have.has(r.id));
};

const withPage = (path: string, limit: number, cursor?: string) => {
  const ask = `limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  return `${path}${path.includes("?") ? "&" : "?"}${ask}`;
};

/** the cursor is of another list or order, or too old: only the first page can be asked for again */
const badCursor = (e: unknown) => e instanceof ApiError && e.code === "cursor";

/**
 * A list that comes in pages (`{ items, nextCursor, total }`). Works like `useApi`: `path = null`
 * skips it, a changed path or `deps` starts again, and the rows stay on screen while that runs.
 * `reload` asks again for as many rows as are on screen, so nobody loses their place after an action.
 * `X` is what a list sends besides its rows (`counts`, `waiting`); a later page replaces it too.
 */
export function usePages<T extends Row, X = unknown>(path: string | null, deps: unknown[] = [], limit = PAGE) {
  const [ask, setAsk] = useState({ tick: 0, rows: 0 });
  const base = path ? `${path}#${deps.map((d) => String(d)).join("|")}` : null;
  const key = base ? `${base}#${ask.tick}` : null;
  const [slot, setSlot] = useState<Slot<T, X>>({ key: null, data: null, error: null });
  const [more, setMore] = useState<{ key: string | null; busy: boolean; error: string | null }>({ key: null, busy: false, error: null });
  /** the list on screen, for an answer that arrives after it changed */
  const now = useRef<{ key: string | null; base: string | null; shown: number; busy: string | null }>({ key: null, base: null, shown: 0, busy: null });

  useEffect(() => {
    now.current.key = key;
    now.current.shown = slot.data?.items.length ?? 0;
  });

  useEffect(() => {
    if (!path || !key) return;
    let live = true;
    // the same list again keeps the length it had; another list starts at one page
    const rows = now.current.base === base ? Math.max(limit, ask.rows) : limit;
    now.current.base = base;
    api<Page<T, X>>(withPage(path, rows)).then(
      (data) => live && setSlot({ key, data, error: null }),
      (e: unknown) => live && setSlot((s) => ({ key, data: s.data, error: (e as Error).message })),
    );
    return () => {
      live = false;
    };
  }, [path, base, key, limit, ask.rows]);

  const reload = useCallback(() => setAsk((a) => ({ tick: a.tick + 1, rows: now.current.shown })), []);
  const settled = slot.key === key;
  const cursor = settled ? (slot.data?.nextCursor ?? null) : null;

  const loadMore = useCallback(() => {
    if (!path || !key || !cursor || now.current.busy === cursor) return;
    now.current.busy = cursor;
    setMore({ key, busy: true, error: null });
    api<Page<T, X>>(withPage(path, limit, cursor)).then(
      (next) => {
        now.current.busy = null;
        if (now.current.key !== key) return;
        setSlot((s) => (s.key === key && s.data ? { ...s, data: { ...s.data, ...next, items: [...s.data.items, ...fresh(s.data.items, next.items)] } } : s));
        setMore({ key, busy: false, error: null });
      },
      (e: unknown) => {
        now.current.busy = null;
        if (now.current.key !== key) return;
        setMore({ key, busy: false, error: badCursor(e) ? null : (e as Error).message });
        if (badCursor(e)) reload();
      },
    );
  }, [path, key, cursor, limit, reload]);

  /** changes the rows on screen without asking the server; `total` follows the rows that came or went */
  const setItems = useCallback(
    (next: (items: T[]) => T[]) =>
      setSlot((s) => {
        if (!s.data) return s;
        const items = next(s.data.items);
        return { ...s, data: { ...s.data, items, total: Math.max(0, s.data.total + items.length - s.data.items.length) } };
      }),
    [],
  );

  /** the same for what came with the rows */
  const setData = useCallback((next: (data: Page<T, X>) => Page<T, X>) => setSlot((s) => (s.data ? { ...s, data: next(s.data) } : s)), []);

  return {
    data: slot.data,
    error: settled ? slot.error : null,
    loading: !!key && !settled,
    reload,
    setItems,
    setData,
    /** what `LoadMore` needs */
    more: {
      shown: slot.data?.items.length ?? 0,
      total: slot.data?.total ?? 0,
      left: !!cursor,
      busy: more.key === key && more.busy,
      error: more.key === key ? more.error : null,
      load: loadMore,
    },
  };
}

/** every row of a list, for a file or a sum: one page after the other, `first` being a page already here */
export async function everyRow<T extends Row>(path: string, first?: { items: T[]; page: PageInfo }): Promise<T[]> {
  let rows = first?.items ?? [];
  let cursor = first ? first.page.nextCursor : "";
  while (cursor !== null) {
    const next: PageInfo & { items: T[] } = await api(withPage(path, 100, cursor || undefined));
    rows = [...rows, ...fresh(rows, next.items)];
    cursor = next.nextCursor;
  }
  return rows;
}

export type More = ReturnType<typeof usePages>["more"];

/**
 * The pages after one that came inside another answer (the reviews of a profile, the payouts of a
 * year): `first` is that page, `path` the list it is the start of.
 */
export function useRest<T extends Row>(path: string, first: { items: T[]; page: PageInfo } | null, limit = PAGE) {
  type Rest = { of: unknown; rows: T[]; cursor: string | null; total: number; busy: boolean; error: string | null };
  const [rest, setRest] = useState<Rest | null>(null);
  // a new first page (the answer was asked for again) drops what was read after the old one
  const mine = first && rest?.of === first.items ? rest : null;
  const items = first ? (mine ? [...first.items, ...fresh(first.items, mine.rows)] : first.items) : [];
  const cursor = mine ? mine.cursor : (first?.page.nextCursor ?? null);
  const total = mine ? mine.total : (first?.page.total ?? 0);
  const busy = !!mine?.busy;

  const load = () => {
    if (!first || !cursor || busy) return;
    const of = first.items;
    const start: Rest = { of, rows: mine?.rows ?? [], cursor, total, busy: true, error: null };
    setRest(start);
    api<PageInfo & { items: T[] }>(withPage(path, limit, cursor)).then(
      (next) => setRest((r) => (r?.of === of ? { of, rows: [...r.rows, ...fresh(r.rows, next.items)], cursor: next.nextCursor, total: next.total, busy: false, error: null } : r)),
      (e: unknown) => setRest((r) => (r?.of === of ? { ...r, busy: false, error: (e as Error).message } : r)),
    );
  };
  return { items, more: { shown: items.length, total, left: !!cursor, busy, error: mine?.error ?? null, load } satisfies More };
}

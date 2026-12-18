"use client";

/**
 * The planner's data: loaded once, then changed in place. Every change shows at once and is sent to
 * the API behind it; if the API refuses, the change is taken back and a plain line says so. A deletion
 * is sent 5 s later, so it can be taken back.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { everyRow } from "@/lib/api/pages";
import { useUndo } from "@/components/ui/Toast";
import type { CrmStage, DealType, PayStatus, PlannerCheck, PlannerData, PlannerItem, PlannerKind, PlannerStatus, Platform, ScriptData } from "@/lib/api/types";

/** the fields a creator can change; `null` clears the ones that can be empty */
export type ItemPatch = Partial<{
  kind: PlannerKind;
  title: string;
  status: PlannerStatus;
  date: string | null;
  time: string | null;
  platforms: Platform[];
  brand: string;
  dealType: DealType | null;
  amount: number;
  pay: PayStatus;
  notes: string;
  checklist: PlannerCheck[];
  draftUrl: string | null;
  postUrl: string | null;
  views: number | null;
  crmStage: CrmStage | null;
  scriptData: ScriptData | null;
  gmv: number | null;
  whtPct: number;
  taxDocUrl: string | null;
  taxYear: number | null;
  clientContact: string;
}>;
export type NewItem = ItemPatch & { title: string };
export type Saved<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };

export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

/** the item as the server will store it after this change (it applies the same two money rules) */
function applied(it: PlannerItem, p: ItemPatch): PlannerItem {
  const next: Record<string, unknown> = { ...it };
  for (const [k, v] of Object.entries(p)) {
    if (v === null) delete next[k];
    else if (v !== undefined) next[k] = v;
  }
  const out = next as unknown as PlannerItem;
  if (out.amount > 0 && out.pay === "none") out.pay = "waiting";
  if (out.amount === 0 && out.kind !== "income") out.pay = "none";
  return out;
}

const blank = (id: string, now: string): PlannerItem => ({ id, kind: "content", title: "", status: "idea", platforms: [], brand: "", amount: 0, pay: "none", notes: "", checklist: [], createdAt: now, updatedAt: now });

/** the calendar and the sums need every order, so the pages after the first are read too */
async function readPlanner(): Promise<PlannerData> {
  const d = await api<PlannerData>("/v1/hub/planner");
  if (!d.ordersPage?.nextCursor) return d;
  return { ...d, orders: await everyRow("/v1/hub/planner/orders", { items: d.orders, page: d.ordersPage }) };
}

export function usePlanner() {
  const [data, setData] = useState<PlannerData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // the latest data, so a change made while another is still on its way starts from the right list
  const latest = useRef<PlannerData | null>(null);
  // changes still on their way, per item: the server's copy is taken only when the last one lands
  const inFlight = useRef(new Map<string, number>());
  // deleted here, and the server may not know yet: a reload must not bring them back
  const hidden = useRef(new Set<string>());
  const { offer } = useUndo();

  const commit = useCallback((next: PlannerData) => {
    latest.current = next;
    setData(next);
  }, []);
  const mutate = useCallback(
    (fn: (items: PlannerItem[]) => PlannerItem[]) => {
      const cur = latest.current;
      if (cur) commit({ ...cur, items: fn(cur.items) });
    },
    [commit],
  );

  useEffect(() => {
    let live = true;
    readPlanner().then(
      (d) => {
        if (!live) return;
        commit({ ...d, items: d.items.filter((x) => !hidden.current.has(x.id)) });
        setLoadError(null);
      },
      (e: unknown) => live && setLoadError((e as Error).message),
    );
    return () => {
      live = false;
    };
  }, [tick, commit]);

  const create = useCallback(
    async (draft: NewItem, opts?: { quiet?: boolean }): Promise<Saved<{ item: PlannerItem }>> => {
      const id = newId("tmp");
      const base = blank(id, new Date().toISOString());
      if (draft.kind === "income") base.status = "posted";
      mutate((l) => [...l, applied(base, draft)]);
      try {
        const { item } = await api<{ item: PlannerItem }>("/v1/hub/planner/items", { body: draft });
        mutate((l) => l.map((x) => (x.id === id ? item : x)));
        return { ok: true, item };
      } catch (e) {
        const error = (e as Error).message;
        mutate((l) => l.filter((x) => x.id !== id));
        if (!opts?.quiet) setNotice(`เพิ่ม “${draft.title}” ไม่สำเร็จ จึงเอาออกจากรายการแล้ว (${error})`);
        return { ok: false, error };
      }
    },
    [mutate],
  );

  const patch = useCallback(
    async (id: string, changes: ItemPatch, opts?: { quiet?: boolean }): Promise<Saved> => {
      const cur = latest.current?.items.find((x) => x.id === id);
      if (!cur) return { ok: false, error: "ไม่พบรายการนี้แล้ว" };
      // what to put back if the save fails: the changed fields, and pay (the money rules may move it)
      const undo: Record<string, unknown> = { pay: cur.pay };
      for (const k of Object.keys(changes)) undo[k] = (cur as unknown as Record<string, unknown>)[k];
      mutate((l) => l.map((x) => (x.id === id ? applied(x, changes) : x)));
      const n = inFlight.current;
      n.set(id, (n.get(id) ?? 0) + 1);
      try {
        const { item } = await api<{ item: PlannerItem }>(`/v1/hub/planner/items/${id}`, { method: "PATCH", body: changes });
        n.set(id, (n.get(id) ?? 1) - 1);
        if (!n.get(id)) mutate((l) => l.map((x) => (x.id === id ? item : x)));
        return { ok: true };
      } catch (e) {
        const error = (e as Error).message;
        n.set(id, (n.get(id) ?? 1) - 1);
        mutate((l) => l.map((x) => (x.id === id ? ({ ...x, ...undo } as PlannerItem) : x)));
        if (!opts?.quiet) setNotice(`บันทึก “${cur.title}” ไม่สำเร็จ จึงคืนค่าเดิมให้แล้ว (${error})`);
        return { ok: false, error };
      }
    },
    [mutate],
  );

  const remove = useCallback(
    (...ids: string[]) => {
      const before = latest.current?.items ?? [];
      const rows = before.filter((x) => ids.includes(x.id));
      if (!rows.length) return;
      rows.forEach((x) => hidden.current.add(x.id));
      mutate((l) => l.filter((x) => !ids.includes(x.id)));
      const gone = new Set<string>();
      offer(rows.length === 1 ? `ลบ “${rows[0].title}” แล้ว` : `ลบ ${rows.length} รายการแล้ว`, {
        commit: () => Promise.all(rows.map((x) => api(`/v1/hub/planner/items/${x.id}`, { method: "DELETE", keepalive: true }).then(() => gone.add(x.id)))),
        back: () => {
          const again = rows.filter((x) => !gone.has(x.id));
          again.forEach((x) => hidden.current.delete(x.id));
          // each to the place it had
          mutate((l) => {
            const next = [...l];
            for (const x of again) if (!next.some((y) => y.id === x.id)) next.splice(before.indexOf(x), 0, x);
            return next;
          });
        },
      });
    },
    [mutate, offer],
  );

  return {
    items: data?.items ?? null,
    orders: data?.orders ?? [],
    loading: !data && !loadError,
    loadError,
    reload: useCallback(() => {
      setLoadError(null);
      setTick((t) => t + 1);
    }, []),
    notice,
    say: setNotice,
    create,
    patch,
    remove,
  };
}
export type Planner = ReturnType<typeof usePlanner>;

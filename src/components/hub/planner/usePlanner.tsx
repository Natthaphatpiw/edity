"use client";

/**
 * The planner's data: loaded once, then changed in place. Every change shows at once and is sent to
 * the API behind it; if the API refuses, the change is taken back and a plain line says so.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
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

export function usePlanner() {
  const [data, setData] = useState<PlannerData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // the latest data, so a change made while another is still on its way starts from the right list
  const latest = useRef<PlannerData | null>(null);
  // changes still on their way, per item: the server's copy is taken only when the last one lands
  const inFlight = useRef(new Map<string, number>());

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
    api<PlannerData>("/v1/hub/planner").then(
      (d) => {
        if (!live) return;
        commit(d);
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
    async (id: string): Promise<Saved> => {
      const cur = latest.current?.items.find((x) => x.id === id);
      if (!cur) return { ok: true };
      mutate((l) => l.filter((x) => x.id !== id));
      try {
        await api(`/v1/hub/planner/items/${id}`, { method: "DELETE" });
        return { ok: true };
      } catch (e) {
        const error = (e as Error).message;
        mutate((l) => (l.some((x) => x.id === id) ? l : [...l, cur]));
        setNotice(`ลบ “${cur.title}” ไม่สำเร็จ จึงใส่กลับให้แล้ว (${error})`);
        return { ok: false, error };
      }
    },
    [mutate],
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

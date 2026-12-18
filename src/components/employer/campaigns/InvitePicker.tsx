"use client";

import { useEffect, useState } from "react";
import { api, needsPlan } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import type { Campaign, CampaignMember, CreatorCard, MarketCategory } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { LoadMore } from "@/components/ui/LoadMore";
import { SampleTag } from "@/components/ui/Marks";
import { Segmented } from "@/components/ui/Pick";
import { Verified } from "@/components/market/Cover";
import { Initial } from "@/components/shell/AccountButton";
import { topPlatform } from "@/components/market/CreatorCard";
import { Dropdown, Empty, Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { useLastMatch } from "../Brief";
import { CATEGORY_OPTIONS } from "../controls";
import { PlanLimit } from "../plan-state";

type Source = "search" | "saved" | "match";
/** the server takes this many in one go */
const MAX = 50;

/** pick several creators (search, the saved list, or the last AI Match) and invite them together */
export function InvitePicker({ campaign, members, onInvited, onClose }: { campaign: Campaign; members: CampaignMember[]; onInvited: (text: string) => void; onClose: () => void }) {
  const last = useLastMatch();
  const [source, setSource] = useState<Source>("search");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState<MarketCategory | "">(campaign.category);
  const [picked, setPicked] = useState<Map<string, CreatorCard>>(new Map());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<string | null>(null);

  // the list follows the typing, a moment behind it
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const query = new URLSearchParams({ open: "1", ...(term ? { q: term } : {}), ...(category ? { category } : {}) });
  const found = usePages<CreatorCard>(source === "search" ? `/v1/market/creators?${query}` : null);
  const saved = useApi<{ items: CreatorCard[] }>(source === "saved" ? "/v1/employer/saved" : null);
  const list = source === "match" ? { data: { items: last?.res.results.map((r) => r.creator) ?? [] }, error: null, reload: () => undefined } : source === "saved" ? saved : found;

  const inside = new Set(members.map((m) => m.creatorId));
  const toggle = (c: CreatorCard) =>
    setPicked((m) => {
      const next = new Map(m);
      if (!next.delete(c.id) && next.size < MAX) next.set(c.id, c);
      return next;
    });

  const send = async () => {
    if (busy || !picked.size) return;
    setBusy(true);
    setError(null);
    setLimit(null);
    try {
      const r = await api<{ invited: number }>(`/v1/employer/campaigns/${campaign.id}/invite`, { body: { creatorIds: [...picked.keys()], note: note.trim() } });
      const missed = picked.size - r.invited;
      onInvited(`ชวนแล้ว ${r.invited} คน${missed > 0 ? ` อีก ${missed} คนชวนไม่ได้ เพราะอยู่ในแคมเปญแล้วหรือปิดโปรไฟล์ไป` : ""}`);
    } catch (e) {
      if (needsPlan(e)) setLimit((e as Error).message);
      else setError((e as Error).message);
      setBusy(false);
    }
  };

  const sources: [Source, string][] = [["search", "ค้นหา"], ["saved", "ที่เก็บไว้"], ...(last?.res.results.length ? ([["match", "ผล AI Match ล่าสุด"]] as [Source, string][]) : [])];

  return (
    <Modal
      wide
      title="ชวนครีเอเตอร์"
      sub="เลือกได้หลายคนแล้วชวนพร้อมกัน ยังไม่เสียเงินจนกว่าจะกดจ้าง"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <span className="mr-auto text-sm text-ink-2" role="status">
            เลือกแล้ว <span className="tnum font-semibold text-ink">{picked.size}</span> คน
          </span>
          <Button onClick={() => void send()} disabled={busy || !picked.size}>
            {busy ? "กำลังชวน" : picked.size ? `ชวน ${picked.size} คน` : "ชวน"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Segmented options={sources} value={source} onChange={setSource} label="ดูรายชื่อจาก" size="sm" className="justify-self-start max-sm:w-full" />
        {source === "search" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-[minmax(0,1fr)_200px]">
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="ค้นหาครีเอเตอร์" placeholder="ชื่อ หรือสิ่งที่ทำ เช่น สกินแคร์" className={inputClass} />
            <Dropdown value={category} onChange={setCategory} options={[["", "ทุกหมวด"], ...CATEGORY_OPTIONS]} label="หมวด" />
          </div>
        )}

        {list.error ? (
          <div className="grid grid-cols-1 justify-items-start gap-2">
            <Problem className="w-full">{list.error}</Problem>
            <Button variant="line" size="sm" onClick={list.reload}>
              ลองอีกครั้ง
            </Button>
          </div>
        ) : !list.data ? (
          <div className="grid gap-2.5" aria-busy="true" aria-label="กำลังโหลดรายการ">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-ink/5" />
            ))}
          </div>
        ) : list.data.items.length === 0 ? (
          <Empty plain icon={source === "saved" ? "star" : "search"} title={source === "saved" ? "ยังไม่ได้เก็บใครไว้" : "ไม่พบครีเอเตอร์ที่รับงานอยู่ตามที่ค้น"}>
            {source === "saved" ? undefined : "ลองเปลี่ยนคำหรือเลือกทุกหมวด"}
          </Empty>
        ) : (
          <ul className="divide-y divide-line-2 border-y border-line-2">
            {list.data.items.map((c) => {
              const top = topPlatform(c);
              const there = inside.has(c.id);
              const on = picked.has(c.id);
              return (
                <li key={c.id}>
                  <label className={cn("-mx-2 my-0.5 flex min-h-15 items-center gap-3 rounded-2xl px-2 py-2 transition-colors", there ? "opacity-60" : on ? "cursor-pointer bg-n-100" : "cursor-pointer hover:bg-n-100")}>
                    <input type="checkbox" checked={on} disabled={there || (!on && picked.size >= MAX)} onChange={() => toggle(c)} className="size-5 shrink-0 accent-ink" />
                    <Initial name={c.name} size={40} image={c.avatar} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className="truncate">{c.name}</span>
                        {c.verified && <Verified />}
                        {c.demo && <SampleTag className="shrink-0" />}
                      </span>
                      <span className="block truncate text-sm text-ink-2">
                        {there
                          ? "อยู่ในแคมเปญนี้แล้ว"
                          : [top && `ผู้ติดตาม ${count(top.followers)}`, c.score !== undefined && `คะแนนบน Edity ${c.score}`, c.boosted && "โปรโมต", c.tagline].filter(Boolean).join(", ")}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-right text-sm text-ink-2">{c.rateFrom > 0 ? `เริ่ม ${baht(c.rateFrom)}` : ""}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {source === "search" && found.data && !found.error && <LoadMore small more={found.more} unit="คน" className="!mt-0" />}

        <Field label="ข้อความถึงครีเอเตอร์" hint="ส่งไปพร้อมบรีฟและค่าจ้างของแคมเปญ" optional>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="เช่น ชอบคลิปรีวิวครัวของคุณมาก" className={inputClass} />
        </Field>
        {[...picked.values()].some((c) => c.demo) && <p className="text-sm text-ink-2">ครีเอเตอร์ตัวอย่างตอบรับทันที มีไว้ให้ซ้อมใช้ระบบ ไม่มีเงินจริง</p>}
        {limit && <PlanLimit message={limit} onUpgraded={() => setLimit(null)} />}
        {error && <Problem>{error}</Problem>}
      </div>
    </Modal>
  );
}

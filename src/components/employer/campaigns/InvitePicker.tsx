"use client";

import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { api, needsPlan } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { Campaign, CampaignMember, CreatorCard, MarketCategory } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { SampleTag } from "@/components/ui/Marks";
import { Initial } from "@/components/shell/AccountButton";
import { topPlatform } from "@/components/market/CreatorCard";
import { Chips, Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { useLastMatch } from "../Brief";
import { CATEGORY_OPTIONS, Dropdown } from "../controls";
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
  const found = useApi<{ items: CreatorCard[] }>(source === "search" ? `/v1/market/creators?${query}` : null);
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
          <span className="mr-auto text-[14px] text-ink-2" role="status">
            เลือกแล้ว <span className="tnum font-semibold text-ink">{picked.size}</span> คน
          </span>
          <Button onClick={() => void send()} disabled={busy || !picked.size}>
            {busy ? "กำลังชวน" : picked.size ? `ชวน ${picked.size} คน` : "ชวน"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Chips options={sources} value={[source]} onChange={(v) => setSource(v[0] ?? "search")} single label="ดูรายชื่อจาก" />
        {source === "search" && (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="ค้นหาครีเอเตอร์" placeholder="ชื่อ หรือสิ่งที่ทำ เช่น สกินแคร์" className={inputClass} />
            <Dropdown value={category} onChange={setCategory} options={[["", "ทุกหมวด"], ...CATEGORY_OPTIONS]} label="หมวด" />
          </div>
        )}

        {list.error ? (
          <div className="grid justify-items-start gap-2">
            <Problem className="w-full">{list.error}</Problem>
            <Button variant="line" size="sm" className="h-10" onClick={list.reload}>
              ลองอีกครั้ง
            </Button>
          </div>
        ) : !list.data ? (
          <div className="h-60 animate-pulse rounded-[12px] bg-n-100" aria-busy />
        ) : list.data.items.length === 0 ? (
          <p className="rounded-[12px] border border-dashed border-n-300 px-4 py-8 text-center text-[14.5px] text-ink-2">
            {source === "saved" ? "ยังไม่ได้เก็บใครไว้" : "ไม่พบครีเอเตอร์ที่รับงานอยู่ตามที่ค้น ลองเปลี่ยนคำหรือเลือกทุกหมวด"}
          </p>
        ) : (
          <ul className="divide-y divide-line-2 rounded-[12px] border border-line">
            {list.data.items.map((c) => {
              const top = topPlatform(c);
              const there = inside.has(c.id);
              const on = picked.has(c.id);
              return (
                <li key={c.id}>
                  <label className={cn("flex min-h-14 items-center gap-3 px-3.5 py-2.5", there ? "opacity-60" : "cursor-pointer hover:bg-n-50")}>
                    <input type="checkbox" checked={on} disabled={there || (!on && picked.size >= MAX)} onChange={() => toggle(c)} className="size-5 shrink-0 accent-ink" />
                    <Initial name={c.name} size={36} image={c.avatar} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[15px] font-medium">
                        <span className="truncate">{c.name}</span>
                        {c.verified && <BadgeCheck size={15} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
                        {c.demo && <SampleTag className="shrink-0" />}
                      </span>
                      <span className="block truncate text-[13px] text-ink-2">
                        {there
                          ? "อยู่ในแคมเปญนี้แล้ว"
                          : [top && `ผู้ติดตาม ${count(top.followers)}`, c.score !== undefined && `คะแนนบน Edity ${c.score}`, c.boosted && "โปรโมต", c.tagline].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-right text-[13.5px] text-ink-2">{c.rateFrom > 0 ? `เริ่ม ${baht(c.rateFrom)}` : ""}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <Field label="ข้อความถึงครีเอเตอร์" hint="ส่งไปพร้อมบรีฟและค่าจ้างของแคมเปญ" optional>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="เช่น ชอบคลิปรีวิวครัวของคุณมาก" className={inputClass} />
        </Field>
        {[...picked.values()].some((c) => c.demo) && <p className="text-[13.5px] text-ink-2">ครีเอเตอร์ตัวอย่างตอบรับทันที มีไว้ให้ซ้อมใช้ระบบ ไม่มีเงินจริง</p>}
        {limit && <PlanLimit message={limit} onUpgraded={() => setLimit(null)} />}
        {error && <Problem>{error}</Problem>}
      </div>
    </Modal>
  );
}

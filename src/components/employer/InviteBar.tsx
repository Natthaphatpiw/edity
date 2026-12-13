"use client";

import Link from "next/link";
import { useState } from "react";
import { api, needsPlan } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { Campaign, CreatorCard } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chips } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Dropdown } from "./controls";
import { PlanLimit } from "./plan-state";

/** invites several of the matched creators to a running campaign in one go */
export function InviteBar({ creators }: { creators: CreatorCard[] }) {
  const userId = useSession((s) => s.user?.id);
  const { data, error: loadError, reload } = useApi<{ items: Campaign[] }>(userId ? "/v1/employer/campaigns" : null, [userId]);
  const [campaignId, setCampaignId] = useState("");
  const [picked, setPicked] = useState<string[]>(() => creators.map((c) => c.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; n: number; missed: number } | null>(null);

  const open = data?.items.filter((c) => c.status !== "completed") ?? [];
  const target = campaignId || open[0]?.id || "";

  const send = async () => {
    if (busy || !target || !picked.length) return;
    setBusy(true);
    setError(null);
    setLimit(null);
    setDone(null);
    try {
      const r = await api<{ invited: number }>(`/v1/employer/campaigns/${target}/invite`, { body: { creatorIds: picked } });
      setDone({ id: target, n: r.invited, missed: picked.length - r.invited });
    } catch (e) {
      if (needsPlan(e)) setLimit((e as Error).message);
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!data && !loadError) return null;
  return (
    <section aria-labelledby="invite-h" className="mt-4 rounded-[16px] border border-line bg-white px-4 py-4 sm:px-5">
      <h4 id="invite-h" className="text-[15.5px] font-semibold">
        ชวนหลายคนพร้อมกัน
      </h4>
      {loadError ? (
        <div className="mt-2 grid justify-items-start gap-2">
          <Problem className="w-full">โหลดแคมเปญไม่ได้ {loadError}</Problem>
          <Button variant="line" size="sm" className="h-10" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : open.length === 0 ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[52ch] text-[14.5px] text-ink-2">สร้างแคมเปญก่อน แล้วชวนคนในรายชื่อนี้ได้เลย รายชื่อยังอยู่ตอนกลับมา</p>
          <ButtonLink href="/employer/campaigns?new=1" variant="line">
            สร้างแคมเปญ
          </ButtonLink>
        </div>
      ) : (
        <div className="mt-3 grid gap-3">
          <Chips options={creators.map((c) => [c.id, c.name] as const)} value={picked} onChange={setPicked} label="คนที่จะชวน" />
          <div className="flex flex-wrap items-center gap-2">
            <Dropdown value={target} onChange={setCampaignId} options={open.map((c) => [c.id, c.title] as const)} label="แคมเปญ" className="sm:w-auto sm:max-w-[340px]" />
            <Button onClick={() => void send()} disabled={busy || !picked.length}>
              {busy ? "กำลังชวน" : `ชวน ${picked.length} คน`}
            </Button>
          </div>
          {error && <Problem>{error}</Problem>}
          {limit && <PlanLimit message={limit} onUpgraded={() => setLimit(null)} />}
          {done && (
            <p role="status" className="text-[14.5px]">
              {done.n > 0 ? `ชวนแล้ว ${done.n} คน` : "ไม่มีใครถูกชวนเพิ่ม"}
              {done.missed > 0 && ` อีก ${done.missed} คนอยู่ในแคมเปญแล้วหรือปิดโปรไฟล์ไป`}{" "}
              <Link href={`/employer/campaigns?id=${done.id}`} className="font-semibold underline underline-offset-4">
                ไปที่แคมเปญ
              </Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

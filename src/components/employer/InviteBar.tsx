"use client";

import Link from "next/link";
import { useState } from "react";
import { api, needsPlan } from "@/lib/api/client";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { Campaign, CreatorCard } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LoadMore } from "@/components/ui/LoadMore";
import { Chips, Dropdown } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { PlanLimit } from "./plan-state";

/** invites several of the matched creators to a running campaign in one go */
export function InviteBar({ creators }: { creators: CreatorCard[] }) {
  const userId = useSession((s) => s.user?.id);
  const { data, error: loadError, reload, more } = usePages<Campaign>(userId ? "/v1/employer/campaigns?open=1" : null, [userId], 50);
  const [campaignId, setCampaignId] = useState("");
  const [picked, setPicked] = useState<string[]>(() => creators.map((c) => c.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; n: number; missed: number } | null>(null);

  const open = data?.items ?? [];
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
    <Card aria-labelledby="invite-h" className="mt-4 md:mt-5">
      <h4 id="invite-h" className="text-xl font-semibold">
        ชวนหลายคนพร้อมกัน
      </h4>
      {loadError ? (
        <div className="mt-2 grid justify-items-start gap-2">
          <Problem className="w-full">โหลดแคมเปญไม่ได้ {loadError}</Problem>
          <Button variant="line" size="sm" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : open.length === 0 ? (
        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[52ch] text-sm text-ink-2">สร้างแคมเปญก่อน แล้วชวนคนในรายชื่อนี้ได้เลย รายชื่อยังอยู่ตอนกลับมา</p>
          <ButtonLink href="/employer/campaigns?new=1" variant="line">
            สร้างแคมเปญ
          </ButtonLink>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
          <Chips options={creators.map((c) => [c.id, c.name] as const)} value={picked} onChange={setPicked} label="คนที่จะชวน" />
          <div className="flex flex-wrap items-center gap-2">
            <Dropdown value={target} onChange={setCampaignId} options={open.map((c) => [c.id, c.title] as const)} label="แคมเปญ" className="sm:!w-auto sm:max-w-[340px]" />
            <Button onClick={() => void send()} disabled={busy || !picked.length}>
              {busy ? "กำลังชวน" : `ชวน ${picked.length} คน`}
            </Button>
          </div>
          <LoadMore small more={more} unit="แคมเปญ" className="!mt-0 !items-start" />
          {error && <Problem>{error}</Problem>}
          {limit && <PlanLimit message={limit} onUpgraded={() => setLimit(null)} />}
          {done && (
            <p role="status" className="rounded-2xl bg-good-tint px-4 py-3 text-sm">
              {done.n > 0 ? `ชวนแล้ว ${done.n} คน` : "ไม่มีใครถูกชวนเพิ่ม"}
              {done.missed > 0 && ` อีก ${done.missed} คนอยู่ในแคมเปญแล้วหรือปิดโปรไฟล์ไป`}{" "}
              <Link href={`/employer/campaigns?id=${done.id}`} className="font-medium underline underline-offset-4">
                ไปที่แคมเปญ
              </Link>
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

"use client";

/** /employer/jobs: the employer's own posts. Open ones first with their offers; closed ones folded away. */
import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { JobPost } from "@/lib/api/types";
import { MARKET_CATEGORIES } from "@/lib/api/types";
import { JOB_GOAL } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Tag } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { RowsSkeleton } from "@/components/market/ServiceCard";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { FeatureJob, useFeatureAddon } from "@/components/deals/FeatureJob";
import { Confirm, Promoted, Rush } from "@/components/deals/shared";

const budget = (j: Pick<JobPost, "budgetMin" | "budgetMax">) =>
  j.budgetMax <= 0 ? "ไม่ได้ระบุงบ" : j.budgetMin === j.budgetMax || j.budgetMin <= 0 ? baht(j.budgetMax) : `${baht(j.budgetMin)} – ${baht(j.budgetMax)}`;

export function EmployerJobs() {
  const { data, error, reload, setData } = useApi<{ posted: JobPost[] }>("/v1/market/jobs/mine");
  const [showClosed, setShowClosed] = useState(false);
  const posted = data?.posted ?? null;
  const removed = posted?.filter((j) => j.removedAt) ?? [];
  const open = posted?.filter((j) => !j.removedAt && j.status === "open") ?? [];
  const closed = posted?.filter((j) => !j.removedAt && j.status !== "open") ?? [];
  const addon = useFeatureAddon(open.length > 0);
  const closedOne = (j: JobPost) => data && setData({ ...data, posted: data.posted.map((x) => (x.id === j.id ? j : x)) });

  return (
    <Page>
      <PageHead
        title="ประกาศงาน"
        sub="ประกาศที่คุณลงไว้ และข้อเสนอที่ครีเอเตอร์ยื่นเข้ามา ราคาที่แต่ละคนเสนอมีแค่คุณที่เห็น"
        action={posted && posted.length > 0 ? <ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink> : undefined}
      />

      <div className="mt-5 md:mt-6">
        {error && !data ? (
          <Empty
            icon="megaphone"
            title="โหลดประกาศของคุณไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !posted ? (
          <RowsSkeleton rows={3} />
        ) : posted.length === 0 ? (
          <Empty icon="megaphone" title="ยังไม่มีประกาศงาน" action={<ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>}>
            <span className="block">เล่างานครั้งเดียว บอกงบและวันส่งงาน ครีเอเตอร์ที่สนใจจะยื่นข้อเสนอพร้อมราคาเข้ามา</span>
            <span className="block">คุณเลือกคนที่ชอบ แล้วจ่ายผ่าน Safe Pay ลงประกาศไม่มีค่าใช้จ่าย</span>
          </Empty>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
            <Card aria-labelledby="open-h">
              <CardHead
                id="open-h"
                title={
                  <>
                    เปิดรับข้อเสนออยู่ <span className="tnum font-normal text-ink-2">{open.length}</span>
                  </>
                }
              />
              {open.length === 0 ? (
                <p className="mt-1.5 text-ink-2">ตอนนี้ไม่มีประกาศที่เปิดอยู่ ลงประกาศใหม่ได้จากปุ่มด้านบน</p>
              ) : (
                <ul className="-mb-3 mt-1.5 divide-y divide-line-2">
                  {open.map((j) => (
                    <OpenRow key={j.id} j={j} addon={addon} onClosed={closedOne} onFeatured={reload} />
                  ))}
                </ul>
              )}
            </Card>

            {removed.length > 0 && (
              <Card aria-labelledby="removed-h">
                <CardHead
                  id="removed-h"
                  title={
                    <>
                      ทีม Edity นำออกแล้ว <span className="tnum font-normal text-ink-2">{removed.length}</span>
                    </>
                  }
                  sub="มีแค่คุณที่ยังเห็นประกาศเหล่านี้ จ้างจากประกาศไม่ได้ งานที่จ่ายเงินแล้วทำต่อได้ตามเดิม"
                />
                <ul className="-mb-3 mt-1.5 divide-y divide-line-2">
                  {removed.map((j) => (
                    <li key={j.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="font-medium">{j.title}</p>
                        <p className="text-sm text-ink-2">
                          ได้ <span className="tnum">{j.proposalCount}</span> ข้อเสนอ ลงเมื่อ {thDate(j.createdAt)}
                        </p>
                      </div>
                      <ButtonLink href={`/jobs/${j.id}`} variant="line" size="sm">
                        เปิดดูประกาศ
                      </ButtonLink>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {closed.length > 0 && (
              <Card as="section" aria-label="ประกาศที่ปิดรับแล้ว" className="!py-2.5">
                <h2>
                  <button
                    type="button"
                    aria-expanded={showClosed}
                    aria-controls="closed-jobs"
                    onClick={() => setShowClosed((v) => !v)}
                    className="flex min-h-12 w-full items-center gap-2 text-left text-lg font-semibold transition-colors hover:text-sky-deep"
                  >
                    ประกาศที่ปิดรับแล้ว <span className="tnum font-normal text-ink-2">{closed.length}</span>
                    <ChevronDown size={18} className={cn("ml-auto text-n-500 transition-transform", showClosed && "rotate-180")} aria-hidden />
                  </button>
                </h2>
                {showClosed && (
                  <ul id="closed-jobs" className="divide-y divide-line-2 border-t border-line-2">
                    {closed.map((j) => (
                      <li key={j.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                        <div className="min-w-0 flex-1 basis-60">
                          <p className="font-medium">{j.title}</p>
                          <p className="text-sm text-ink-2">
                            ปิดรับแล้ว ได้ <span className="tnum">{j.proposalCount}</span> ข้อเสนอ ลงเมื่อ {thDate(j.createdAt)}
                          </p>
                        </div>
                        <ButtonLink href={`/jobs/${j.id}`} variant="line" size="sm">
                          เปิดดูประกาศ
                        </ButtonLink>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}

function OpenRow({ j, addon, onClosed, onFeatured }: { j: JobPost; addon: ReturnType<typeof useFeatureAddon>; onClosed: (j: JobPost) => void; onFeatured: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ job: JobPost } | JobPost>(`/v1/market/jobs/${j.id}/close`, { method: "POST" });
      onClosed("job" in r ? r.job : r);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-[280px]">
          <h3 className="font-medium">
            <Link href={`/jobs/${j.id}`} className="-my-2.5 inline-block py-2.5 hover:underline">
              {j.title}
            </Link>
          </h3>
          <Facts className="mt-0.5 text-sm text-ink-2">
            {MARKET_CATEGORIES[j.category]}
            {j.goal && JOB_GOAL[j.goal].label}
            {
              <>
                งบ <span className="tnum text-ink">{budget(j)}</span>
              </>
            }
            {`ส่งงานภายใน ${thDate(j.due)}`}
          </Facts>
          <p className="mt-2 flex flex-wrap items-center gap-1.5">
            <Tag tone={j.proposalCount > 0 ? "sky" : "plain"}>
              {j.proposalCount > 0 ? (
                <>
                  <span className="tnum">{j.proposalCount}</span> ข้อเสนอ
                </>
              ) : (
                "ยังไม่มีข้อเสนอ"
              )}
            </Tag>
            {j.featured && <Promoted />}
            <Rush job={j} />
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <ButtonLink href={`/jobs/${j.id}`} variant="line" size="sm">
            {j.proposalCount > 0 ? "ดูข้อเสนอ" : "ดูประกาศ"}
          </ButtonLink>
          <Button variant="quiet" size="sm" onClick={() => setAsking(true)}>
            ปิดรับ
          </Button>
        </div>
      </div>
      <div className="mt-3 empty:hidden">
        <FeatureJob job={j} addon={addon} onDone={onFeatured} />
      </div>
      {asking && (
        <Confirm title="ปิดรับข้อเสนอ" yes="ปิดรับข้อเสนอ" danger busy={busy} error={error} onYes={() => void close()} onClose={() => setAsking(false)}>
          {j.proposalCount > 0
            ? "ครีเอเตอร์จะยื่นเพิ่มไม่ได้ และเปิดกลับมาใหม่ไม่ได้ ข้อเสนอที่ได้มาแล้วยังเลือกรับได้เหมือนเดิม"
            : "หลังปิดแล้วเปิดกลับมาใหม่ไม่ได้ ถ้ายังอยากหาครีเอเตอร์ต้องลงประกาศใหม่"}
        </Confirm>
      )}
    </li>
  );
}

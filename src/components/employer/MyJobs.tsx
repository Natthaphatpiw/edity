"use client";

/** /employer/jobs: the employer's own posts. Open ones first with their offers; closed ones folded away. */
import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { JobPost } from "@/lib/api/types";
import { DEAL_TYPES, MARKET_CATEGORIES } from "@/lib/api/types";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

const budget = (j: Pick<JobPost, "budgetMin" | "budgetMax">) =>
  j.budgetMax <= 0 ? "ไม่ได้ระบุงบ" : j.budgetMin === j.budgetMax || j.budgetMin <= 0 ? baht(j.budgetMax) : `${baht(j.budgetMin)} – ${baht(j.budgetMax)}`;

export function EmployerJobs() {
  const { data, error, reload, setData } = useApi<{ posted: JobPost[] }>("/v1/market/jobs/mine");
  const [showClosed, setShowClosed] = useState(false);
  const posted = data?.posted ?? null;
  const open = posted?.filter((j) => j.status === "open") ?? [];
  const closed = posted?.filter((j) => j.status !== "open") ?? [];
  const closedOne = (j: JobPost) => data && setData({ ...data, posted: data.posted.map((x) => (x.id === j.id ? j : x)) });

  return (
    <Page>
      <PageHead
        title="ประกาศงาน"
        sub="ประกาศที่คุณลงไว้ และข้อเสนอที่ครีเอเตอร์ยื่นเข้ามา ราคาที่แต่ละคนเสนอมีแค่คุณที่เห็น"
        action={posted && posted.length > 0 ? <ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink> : undefined}
      />

      <div className="mt-8">
        {error && !data ? (
          <Empty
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
          <ListSkeleton rows={3} />
        ) : posted.length === 0 ? (
          <Empty title="ยังไม่มีประกาศงาน" action={<ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>}>
            <span className="block">เล่างานครั้งเดียว บอกงบและวันส่งงาน ครีเอเตอร์ที่สนใจจะยื่นข้อเสนอพร้อมราคาเข้ามา</span>
            <span className="block">คุณเลือกคนที่ชอบ แล้วจ่ายผ่าน Safe Pay ลงประกาศไม่มีค่าใช้จ่าย</span>
          </Empty>
        ) : (
          <>
            <section aria-labelledby="open-h">
              <h2 id="open-h" className="text-[1.15rem] font-bold leading-tight">
                เปิดรับข้อเสนออยู่ <span className="tnum font-normal text-ink-2">{open.length}</span>
              </h2>
              {open.length === 0 ? (
                <p className="mt-2 text-[14.5px] text-ink-2">ตอนนี้ไม่มีประกาศที่เปิดอยู่ ลงประกาศใหม่ได้จากปุ่มด้านบน</p>
              ) : (
                <ul className="mt-3 divide-y divide-line-2 rounded-[16px] border border-line bg-white">
                  {open.map((j) => (
                    <OpenRow key={j.id} j={j} onClosed={closedOne} />
                  ))}
                </ul>
              )}
            </section>

            {closed.length > 0 && (
              <section className="mt-8">
                <h2>
                  <button
                    type="button"
                    aria-expanded={showClosed}
                    aria-controls="closed-jobs"
                    onClick={() => setShowClosed((v) => !v)}
                    className="-ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[15px] font-semibold text-ink-2 transition-colors hover:bg-n-100 hover:text-ink"
                  >
                    ประกาศที่ปิดรับแล้ว <span className="tnum font-normal">{closed.length}</span>
                    <ChevronDown size={16} className={cn("transition-transform", showClosed && "rotate-180")} aria-hidden />
                  </button>
                </h2>
                {showClosed && (
                  <ul id="closed-jobs" className="mt-2 divide-y divide-line-2 border-y border-line-2">
                    {closed.map((j) => (
                      <li key={j.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-medium">{j.title}</p>
                          <p className="flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-ink-2">
                            <Mark kind="strike" className="h-4 w-4 text-n-500" />
                            ปิดรับแล้ว · <span className="tnum">{j.proposalCount}</span> ข้อเสนอ · ลงเมื่อ {thDate(j.createdAt)}
                          </p>
                        </div>
                        <Link href={`/jobs/${j.id}`} className="inline-flex min-h-10 items-center text-[14px] font-medium underline decoration-n-300 underline-offset-4 hover:decoration-ink">
                          เปิดดูประกาศ
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </Page>
  );
}

function OpenRow({ j, onClosed }: { j: JobPost; onClosed: (j: JobPost) => void }) {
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
      setError(`ปิดรับไม่สำเร็จ ${(e as Error).message}`);
      setBusy(false);
    }
  };

  return (
    <li className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
        <div className="min-w-0 flex-1 basis-[260px]">
          <p className="text-[13px] text-ink-2">
            {MARKET_CATEGORIES[j.category]}
            {j.dealType && DEAL_TYPES[j.dealType] ? ` · ${DEAL_TYPES[j.dealType]}` : ""}
          </p>
          <h3 className="mt-0.5 text-[16.5px] font-semibold leading-snug">
            <Link href={`/jobs/${j.id}`} className="hover:underline">
              {j.title}
            </Link>
          </h3>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[14px] text-ink-2">
            <span className={cn("inline-flex items-center gap-1.5", j.proposalCount > 0 && "font-semibold text-ink")}>
              <Mark kind={j.proposalCount > 0 ? "now" : "wait"} className="h-4 w-4" />
              {j.proposalCount > 0 ? (
                <>
                  <span className="tnum">{j.proposalCount}</span> ข้อเสนอ
                </>
              ) : (
                "ยังไม่มีข้อเสนอ"
              )}
            </span>
            <span>
              งบ <span className="tnum">{budget(j)}</span>
            </span>
            <span>ส่งงานภายใน {thDate(j.due)}</span>
          </p>
        </div>
        {!asking && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <ButtonLink href={`/jobs/${j.id}`} variant={j.proposalCount > 0 ? "ink" : "line"} size="sm" className="h-10 px-4">
              {j.proposalCount > 0 ? "ดูข้อเสนอ" : "ดูประกาศ"}
            </ButtonLink>
            <Button variant="quiet" size="sm" className="h-10" onClick={() => setAsking(true)}>
              ปิดรับ
            </Button>
          </div>
        )}
      </div>
      {asking && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dashed border-line pt-3">
          <p className="min-w-0 flex-1 basis-[240px] text-[14.5px]">
            {j.proposalCount > 0
              ? "ปิดรับข้อเสนอของประกาศนี้ใช่ไหม ครีเอเตอร์จะยื่นเพิ่มไม่ได้ และเปิดกลับมาใหม่ไม่ได้ ข้อเสนอที่ได้มาแล้วยังเลือกรับได้เหมือนเดิม"
              : "ปิดรับข้อเสนอของประกาศนี้ใช่ไหม หลังปิดแล้วเปิดกลับมาใหม่ไม่ได้ ถ้ายังอยากหาครีเอเตอร์ต้องลงประกาศใหม่"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="danger" size="sm" className="h-10" onClick={() => void close()} disabled={busy}>
              {busy ? "กำลังปิด" : "ปิดรับข้อเสนอ"}
            </Button>
            <Button variant="quiet" size="sm" className="h-10" onClick={() => setAsking(false)} disabled={busy}>
              ยังไม่ปิด
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-bad">
          {error}
        </p>
      )}
    </li>
  );
}

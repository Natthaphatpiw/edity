"use client";

/** Who came to the page and who wrote. Totals for everyone; which clips and which shops are part of Pro. */
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api/client";
import { usePages } from "@/lib/api/pages";
import type { BrandViewRadar, MediaInquiry } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Chips, Empty } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { Skeleton } from "@/components/ui/Skeleton";

const DID: Record<string, string> = { view: "เปิดหน้า", ratecard: "ดูเรตการ์ด", clip: "ดูคลิป", inquiry: "ส่งข้อความ" };

export function KitRadar({ radar, onChange }: { radar: BrandViewRadar; onChange: () => void }) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  const asks = usePages<MediaInquiry>("/v1/mediakit/hub/inquiries", [], 20);
  const clip = (id?: string) => radar.topTargets?.find((t) => t.targetId === id)?.label;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]">
      {!asks.data ? (
        <Card aria-labelledby="asks-h">
          <CardHead id="asks-h" title="ข้อความจากแบรนด์" />
          {asks.error ? (
            <div className="mt-3 grid justify-items-start gap-3">
              <Problem>โหลดข้อความไม่ได้ {asks.error}</Problem>
              <Button variant="line" size="sm" onClick={asks.reload}>
                ลองอีกครั้ง
              </Button>
            </div>
          ) : (
            <Skeleton className="mt-3 h-32" aria-busy="true" aria-label="กำลังโหลดข้อความ" />
          )}
        </Card>
      ) : asks.data.items.length === 0 ? (
        <section aria-labelledby="asks-h">
          <h2 id="asks-h" className="sr-only">
            ข้อความจากแบรนด์
          </h2>
          <Empty icon="chat" title="ยังไม่มีข้อความ">แปะลิงก์ไว้ในโปรไฟล์ TikTok และ Instagram เมื่อแบรนด์กดขอใบเสนอราคา ข้อความจะขึ้นที่นี่และเป็นงานใหม่ในแพลนเนอร์</Empty>
        </section>
      ) : (
        <Card aria-labelledby="asks-h">
          <CardHead
            id="asks-h"
            title={
              <>
                ข้อความจากแบรนด์ <span className="tnum font-normal text-ink-2">{asks.data.total.toLocaleString("th-TH")}</span>
              </>
            }
          />
          <ul className="mt-1 divide-y divide-line-2">
            {asks.data.items.map((q) => (
              <Inquiry key={q.id} q={q} onChange={onChange} />
            ))}
          </ul>
          <LoadMore more={asks.more} unit="ข้อความ" />
        </Card>
      )}

      <Card aria-labelledby="seen-h">
        <CardHead id="seen-h" title="คนที่เข้ามาดู 30 วันล่าสุด" />
        {/* the visits lead; what those people then did follows */}
        <dl className="tnum mt-3">
          <div className="flex items-end justify-between gap-4 pb-3">
            <dt className="text-sm text-ink-2">
              เปิดหน้า <span className="block text-xs">7 วันล่าสุด {radar.views7d}</span>
            </dt>
            <dd className="text-4xl font-semibold">{radar.views30d.toLocaleString("th-TH")}</dd>
          </div>
          {(
            [
              ["ดูเรตการ์ด", radar.rateCardClicks30d],
              ["เล่นคลิป", radar.clipClicks30d],
              ["ส่งข้อความ", radar.inquiries30d],
            ] as const
          ).map(([label, n]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 border-t border-line-2 py-2.5">
              <dt className="text-sm text-ink-2">{label}</dt>
              <dd className="text-lg font-semibold">{n.toLocaleString("th-TH")}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-ink-2">หนึ่งคนนับวันละครั้งต่อหนึ่งอย่าง ไม่นับตอนคุณเปิดดูหน้าตัวเอง</p>
      </Card>

      {radar.isPro ? (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @3xl:grid-cols-2 @4xl:col-span-2">
          <Card aria-labelledby="top-h">
            <CardHead id="top-h" title="คลิปที่ถูกกดดูมากที่สุด" />
            {radar.topTargets?.length ? (
              <ol className="mt-2 divide-y divide-line-2">
                {radar.topTargets.map((t) => (
                  <li key={t.targetId} className="flex items-baseline justify-between gap-4 py-3 text-base">
                    <span className="min-w-0 truncate">{t.label}</span>
                    <span className="tnum shrink-0 text-sm text-ink-2">
                      <b className="text-base font-semibold text-ink">{t.clicks}</b> ครั้ง
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-ink-2">ยังไม่มีคนกดดูคลิปใน 30 วันนี้</p>
            )}
          </Card>
          <Card aria-labelledby="log-h">
            <CardHead id="log-h" title="ล่าสุด" />
            {radar.recentEvents?.length ? (
              <ul className="mt-2 divide-y divide-line-2">
                {radar.recentEvents.map((e) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="text-base font-medium">{e.company || "ไม่ทราบชื่อ"}</span>
                      {e.company && e.category && <span className="text-ink-2"> {e.category}</span>}{" "}
                      <span className="text-ink-2">
                        {DID[e.action] ?? e.action}
                        {e.action === "clip" && clip(e.targetId) && ` ${clip(e.targetId)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm text-ink-2">{thDate(e.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-2">ยังไม่มีคนเข้ามาใน 30 วันนี้</p>
            )}
            <p className="mt-2 text-sm text-ink-2">ชื่อร้านขึ้นเฉพาะคนที่เข้าสู่ระบบด้วยบัญชีนายจ้างของ Edity</p>
          </Card>
        </div>
      ) : (
        <Card tone="sky" className="flex flex-wrap items-center gap-x-6 gap-y-4 @4xl:col-span-2" aria-labelledby="radar-pro-h">
          <div className="min-w-0 flex-1 basis-[280px]">
            <h2 id="radar-pro-h" className="text-xl font-semibold">
              ดูว่าร้านไหนเข้ามา และคลิปไหนดึงคนได้
            </h2>
            <p className="mt-1 max-w-[58ch] text-sm text-n-700">แพ็กเกจ Pro เห็นชื่อร้านที่เข้าสู่ระบบไว้ คลิปที่ถูกกดมากที่สุด และหน้าของคุณจะไม่มีชื่อ Edity ด้านล่าง</p>
          </div>
          <Button onClick={() => openCheckout({ kind: "pro_plan", heading: "ดูว่าร้านไหนสนใจ ด้วย Edity Pro", onSuccess: onChange })}>ดูแพ็กเกจ Pro</Button>
        </Card>
      )}
    </div>
  );
}

const STATUS = [
  ["new", "ใหม่"],
  ["replied", "ตอบแล้ว"],
  ["converted", "ได้งานแล้ว"],
] as const;

function Inquiry({ q, onChange }: { q: MediaInquiry; onChange: () => void }) {
  const [status, setStatus] = useState(q.status);
  const [err, setErr] = useState<string | null>(null);
  const move = async (to: MediaInquiry["status"]) => {
    const was = status;
    setStatus(to);
    setErr(null);
    try {
      await api(`/v1/mediakit/hub/inquiries/${q.id}`, { method: "PATCH", body: { status: to } });
      onChange();
    } catch (e) {
      setStatus(was);
      setErr((e as Error).message);
    }
  };
  return (
    <li className="grid grid-cols-1 gap-3 py-4">
      <div className="min-w-0">
        <p className="text-lg font-medium">{q.brandName}</p>
        <Facts className="tnum text-sm text-ink-2">
          {thDate(q.createdAt)}
          {q.budget > 0 && `งบ ${baht(q.budget)}`}
        </Facts>
        <p className="mt-1 text-base">
          ติดต่อกลับ <span className="select-all font-medium">{q.contact}</span>
        </p>
        {q.message && <p className="mt-2 max-w-[66ch] whitespace-pre-line rounded-2xl bg-n-100 px-4 py-3 text-sm">{q.message}</p>}
        {err && <Problem className="mt-2">{err}</Problem>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Chips single label={`สถานะของ ${q.brandName}`} options={STATUS} value={[status]} onChange={(v) => void move(v[0])} />
        {q.plannerItemId && (
          <Link href="/hub/planner" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-sky-deep hover:text-ink hover:underline">
            อยู่ในแพลนเนอร์แล้ว <ArrowUpRight size={14} aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}

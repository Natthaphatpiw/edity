"use client";

/** Who came to the page and who wrote. Totals for everyone; which clips and which shops are part of Pro. */
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api/client";
import type { BrandViewRadar, MediaInquiry } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Chips, Empty } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";

const DID: Record<string, string> = { view: "เปิดหน้า", ratecard: "ดูเรตการ์ด", clip: "ดูคลิป", inquiry: "ส่งข้อความ" };

export function KitRadar({ radar, onChange }: { radar: BrandViewRadar; onChange: () => void }) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  const clip = (id?: string) => radar.topTargets?.find((t) => t.targetId === id)?.label;
  return (
    <div className="grid gap-10">
      <section aria-labelledby="asks-h">
        <h2 id="asks-h" className="text-[1.15rem] font-bold">
          ข้อความจากแบรนด์
        </h2>
        {radar.inquiries.length === 0 ? (
          <div className="mt-3">
            <Empty title="ยังไม่มีข้อความ">แปะลิงก์ไว้ในโปรไฟล์ TikTok และ Instagram เมื่อแบรนด์กดขอใบเสนอราคา ข้อความจะขึ้นที่นี่และเป็นงานใหม่ในแพลนเนอร์</Empty>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-line-2 border-y border-line-2">
            {radar.inquiries.map((q) => (
              <Inquiry key={q.id} q={q} onChange={onChange} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="seen-h">
        <h2 id="seen-h" className="text-[1.15rem] font-bold">
          คนที่เข้ามาดู 30 วันล่าสุด
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5 sm:grid-cols-4">
          {(
            [
              ["เปิดหน้า", radar.views30d, `7 วันล่าสุด ${radar.views7d}`],
              ["ดูเรตการ์ด", radar.rateCardClicks30d, ""],
              ["เล่นคลิป", radar.clipClicks30d, ""],
              ["ส่งข้อความ", radar.inquiries30d, ""],
            ] as const
          ).map(([label, n, note]) => (
            <div key={label}>
              <dt className="text-[14px] text-ink-2">{label}</dt>
              <dd className="tnum text-[1.6rem] font-bold leading-tight">{n.toLocaleString("th-TH")}</dd>
              {note && <dd className="tnum text-[13px] text-ink-2">{note}</dd>}
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[13.5px] text-ink-2">หนึ่งคนนับวันละครั้งต่อหนึ่งอย่าง ไม่นับตอนคุณเปิดดูหน้าตัวเอง</p>
      </section>

      {radar.isPro ? (
        <div className="grid gap-10 lg:grid-cols-2">
          <section aria-labelledby="top-h" className="min-w-0">
            <h2 id="top-h" className="text-[1.15rem] font-bold">
              คลิปที่ถูกกดดูมากที่สุด
            </h2>
            {radar.topTargets?.length ? (
              <ol className="mt-2 divide-y divide-line-2 border-y border-line-2">
                {radar.topTargets.map((t) => (
                  <li key={t.targetId} className="flex items-baseline justify-between gap-4 py-2.5 text-[15px]">
                    <span className="min-w-0 truncate">{t.label}</span>
                    <span className="tnum shrink-0 text-ink-2">{t.clicks} ครั้ง</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-[14.5px] text-ink-2">ยังไม่มีคนกดดูคลิปใน 30 วันนี้</p>
            )}
          </section>
          <section aria-labelledby="log-h" className="min-w-0">
            <h2 id="log-h" className="text-[1.15rem] font-bold">
              ล่าสุด
            </h2>
            {radar.recentEvents?.length ? (
              <ul className="mt-2 divide-y divide-line-2 border-y border-line-2">
                {radar.recentEvents.map((e) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-4 py-2.5 text-[14.5px]">
                    <span className="min-w-0">
                      <span className="font-medium">{e.company || "ไม่ทราบชื่อ"}</span>
                      {e.company && e.category && <span className="text-ink-2"> {e.category}</span>}{" "}
                      <span className="text-ink-2">
                        {DID[e.action] ?? e.action}
                        {e.action === "clip" && clip(e.targetId) && ` ${clip(e.targetId)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-[13.5px] text-ink-2">{thDate(e.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[14.5px] text-ink-2">ยังไม่มีคนเข้ามาใน 30 วันนี้</p>
            )}
            <p className="mt-2 text-[13.5px] text-ink-2">ชื่อร้านขึ้นเฉพาะคนที่เข้าสู่ระบบด้วยบัญชีนายจ้างของ Edity</p>
          </section>
        </div>
      ) : (
        <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[16px] border border-line px-5 py-5">
          <div className="min-w-0 flex-1 basis-[300px]">
            <h2 className="text-[1.05rem] font-bold">ดูว่าร้านไหนเข้ามา และคลิปไหนดึงคนได้</h2>
            <p className="mt-1 max-w-[58ch] text-[14.5px] text-ink-2">แพ็กเกจ Pro เห็นชื่อร้านที่เข้าสู่ระบบไว้ คลิปที่ถูกกดมากที่สุด และหน้าของคุณจะไม่มีชื่อ Edity ด้านล่าง</p>
          </div>
          <Button onClick={() => openCheckout({ kind: "pro_plan", heading: "ดูว่าร้านไหนสนใจ ด้วย Edity Pro", onSuccess: onChange })}>ดูแพ็กเกจ Pro</Button>
        </section>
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
    <li className="grid gap-x-6 gap-y-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="text-[16px] font-semibold">{q.brandName}</p>
        <p className="tnum text-[14px] text-ink-2">
          {thDate(q.createdAt)}
          {q.budget > 0 && ` · งบ ${baht(q.budget)}`}
        </p>
        <p className="mt-1.5 text-[15px]">
          ติดต่อกลับ <span className="select-all font-medium">{q.contact}</span>
        </p>
        {q.message && <p className="mt-1 max-w-[68ch] whitespace-pre-line text-[14.5px] text-ink-2">{q.message}</p>}
        {err && <Problem className="mt-2">{err}</Problem>}
      </div>
      <div className="grid content-start gap-2 sm:justify-items-end">
        <Chips single label={`สถานะของ ${q.brandName}`} options={STATUS} value={[status]} onChange={(v) => void move(v[0])} />
        {q.plannerItemId && (
          <Link href="/hub/planner" className="inline-flex min-h-10 items-center gap-1 text-[14px] font-medium underline underline-offset-4">
            อยู่ในแพลนเนอร์แล้ว <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
    </li>
  );
}

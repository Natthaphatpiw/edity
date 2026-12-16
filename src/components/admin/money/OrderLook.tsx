"use client";

import { useApi } from "@/lib/api/hooks";
import type { AdminOrder } from "@/lib/api/types";
import { ORDER_STATUS } from "@/lib/market/labels";
import { cn } from "@/lib/util/format";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Button } from "@/components/ui/Button";
import { baht, dateTime, Skeleton } from "../ui";

const BY = { buyer: "ผู้จ้าง", creator: "ครีเอเตอร์", system: "ระบบ" } as const;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** an order as both sides see it, for an admin who has to settle it. Nothing here can be changed, and opening it is logged */
export function OrderLook({ id, onSettle, onClose }: { id: string; onSettle: () => void; onClose: () => void }) {
  const { data, error } = useApi<AdminOrder>(`/v1/admin/money/orders/${id}`);
  const o = data?.order;
  return (
    <Modal
      title={o ? o.title : "รายละเอียดงาน"}
      sub="ดูอย่างเดียว ทุกครั้งที่เปิดดูจะเก็บไว้ในบันทึกการแก้ไข"
      wide
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            ปิด
          </Button>
          <Button onClick={onSettle} disabled={!o || o.status !== "disputed"}>
            ตัดสินงานนี้
          </Button>
        </>
      }
    >
      <Problem>{error}</Problem>
      {!data || !o ? (
        !error && <Skeleton className="h-64" />
      ) : (
        <div className="grid grid-cols-1 gap-7 text-sm">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 rounded-2xl bg-n-100 px-4 py-3.5 sm:grid-cols-2">
            {(
              [
                ["ผู้จ้าง", o.buyerName],
                ["ครีเอเตอร์", o.creatorName],
                ["ผู้จ้างจ่าย", baht(data.payable, true)],
                ["ครีเอเตอร์จะได้", baht(data.creatorNet, true)],
                ["ข้อตกลง", `${o.packageName} แก้ได้ ${o.revisionsAllowed} รอบ ใช้ไป ${o.revisionsUsed}`],
                ["ต้องส่ง", o.deliverables.join(", ")],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-ink-2">{k}</dt>
                <dd className="break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          {o.termsText && (
            <details>
              <summary className="inline-flex min-h-10 cursor-pointer items-center font-semibold">สัญญาที่ตกลงกัน</summary>
              <p className="mt-1 whitespace-pre-line break-words rounded-2xl bg-n-100 px-4 py-3 leading-relaxed">{o.termsText}</p>
            </details>
          )}

          <section>
            <h3 className="text-base font-semibold">งานที่ส่ง</h3>
            {o.deliveries.length ? (
              <ul className="mt-1 divide-y divide-line-2">
                {o.deliveries.map((d) => (
                  <li key={`${d.at}-${d.link}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
                    <span className="tnum text-ink-2">{dateTime(d.at)}</span>
                    <a href={d.link} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center font-medium underline underline-offset-4">
                      {d.kind === "post" ? "เปิดโพสต์จริง" : "เปิดร่าง"}
                    </a>
                    {d.note && <span className="min-w-0 break-words text-ink-2">{d.note}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-ink-2">ยังไม่มีการส่งงาน</p>
            )}
          </section>

          {data.comments.length > 0 && (
            <section>
              <h3 className="text-base font-semibold">คอมเมนต์บนคลิป</h3>
              <ul className="mt-2 grid gap-2">
                {data.comments.map((m) => (
                  <li key={`${m.at}-${m.timeSec}`} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-3">
                    <span className="tnum font-semibold">{mmss(m.timeSec)}</span>
                    <span className="break-words">
                      {m.text}
                      <span className="block text-sm text-ink-2">
                        {m.by} รอบที่ {m.round}
                        {m.resolved && " แก้แล้ว"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="text-base font-semibold">ข้อความในห้องงาน</h3>
            {o.messages.length ? (
              <ul className="mt-2 grid gap-2.5">
                {o.messages.map((m) => (
                  <li key={m.id} className={cn("w-fit max-w-[90%] rounded-2xl px-4 py-2.5", m.from === "creator" ? "bg-note-sky" : "bg-n-100")}>
                    <span className="tnum text-xs text-ink-2">
                      {BY[m.from]}, {dateTime(m.at)}
                    </span>
                    <span className="block whitespace-pre-line break-words">{m.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-ink-2">ไม่มีข้อความ</p>
            )}
          </section>

          <section>
            <h3 className="text-base font-semibold">ลำดับเหตุการณ์</h3>
            <ul className="mt-2 grid gap-1.5">
              {o.events.map((e) => (
                <li key={`${e.at}-${e.status}`} className="grid grid-cols-1 gap-x-4 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
                  <span className="tnum text-ink-2">{dateTime(e.at)}</span>
                  <span className="break-words">
                    {BY[e.by]}: {ORDER_STATUS[e.status].label}
                    {e.note && <span className="text-ink-2"> {e.note}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Modal>
  );
}

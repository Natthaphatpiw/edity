"use client";

/** /employer/packs: clips paid for up front. Buy a pack, write one brief, hire until the clips run out. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { PaymentCatalog, UgcPackDef, UgcPackOrder } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

type Packs = { packs: UgcPackDef[]; orders: UgcPackOrder[] };

export function UgcPacksPage() {
  const userId = useSession((s) => s.user?.id);
  const { data, error, reload } = useApi<Packs>("/v1/employer/packs", [userId]);
  return (
    <Page>
      <PageHead title="แพ็กคลิปเหมา" sub="จ่ายครั้งเดียว ได้คลิปไปยิงแอดตามจำนวน เขียนบรีฟเดียวแล้วเลือกครีเอเตอร์เองทุกคลิป" />
      <div className="mt-8">
        {data ? (
          <Body data={data} reload={reload} />
        ) : error ? (
          <Empty
            title="โหลดแพ็กคลิปไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : (
          <ListSkeleton rows={4} />
        )}
      </div>
    </Page>
  );
}

function Body({ data, reload }: { data: Packs; reload: () => void }) {
  const router = useRouter();
  const openCheckout = useCheckout((s) => s.openCheckout);
  const catalog = useApi<PaymentCatalog>("/v1/payments/catalog");
  const [done, setDone] = useState(false);
  const closed = catalog.data?.mode === "closed";
  const nameOf = (o: UgcPackOrder) => data.packs.find((p) => p.id === o.packId)?.name ?? "แพ็กคลิป";
  // a pack that is paid but has no brief yet is the next thing to do
  const waiting = data.orders.filter((o) => !o.campaignId);
  const started = data.orders.filter((o) => o.campaignId);

  return (
    <>
      {(waiting.length > 0 || done) && (
        <section aria-label="แพ็กที่พร้อมเริ่ม" aria-live="polite" className="mb-8 grid gap-3">
          {done && waiting.length === 0 && <p className="text-[15px]">รับชำระแล้ว กำลังเปิดแพ็กให้</p>}
          {waiting.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-ink px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <p className="text-[15.5px] font-semibold">{nameOf(o)} พร้อมใช้แล้ว</p>
                <p className="text-[14px] text-ink-2">เขียนบรีฟเพื่อเริ่มหาครีเอเตอร์ ซื้อเมื่อ {thDate(o.createdAt)}</p>
              </div>
              <Button onClick={() => router.push(`/employer/campaigns?pack=${o.id}`)}>เขียนบรีฟ</Button>
            </div>
          ))}
        </section>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {data.packs.map((p) => (
          <li key={p.id} className="flex flex-col rounded-[16px] border border-line bg-white p-5 sm:p-6">
            <h2 className="text-[1.15rem] font-bold">{p.name}</h2>
            <p className="mt-2">
              <span className="tnum text-[1.9rem] font-bold leading-none">{baht(p.priceThb)}</span>
              <span className="tnum text-[14px] text-ink-2"> ตกคลิปละ {baht(p.perClipThb)}</span>
            </p>
            <ul className="mt-4 grid flex-1 content-start gap-2 text-[15px]">
              {p.includes.map((t) => (
                <li key={t} className="flex gap-2.5">
                  <Dash />
                  <span className="min-w-0">{t}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[14px] text-ink-2">
              ครีเอเตอร์ได้รับข้อเสนอคลิปละ <span className="tnum">{baht(p.creatorThb)}</span>
            </p>
            <Button
              className="mt-4 w-full"
              variant={waiting.length ? "line" : "ink"}
              disabled={closed}
              onClick={() =>
                openCheckout({
                  kind: "ugc_pack",
                  itemId: p.id,
                  onSuccess: () => {
                    setDone(true);
                    reload();
                  },
                })
              }
            >
              ซื้อ {p.clips} คลิป
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-[70ch] text-[14px] text-ink-2">
        {closed
          ? "ตอนนี้ยังไม่เปิดรับชำระเงิน ระหว่างนี้สร้างแคมเปญแบบปกติได้"
          : "ได้ไฟล์คลิปไปใช้เอง ไม่รวมการโพสต์ลงช่องของครีเอเตอร์ ราคานี้รวมค่าบริการแล้ว ไม่ใช่รายเดือน"}
      </p>

      <section className="mt-10 border-t border-line-2 pt-6" aria-labelledby="how-h">
        <h2 id="how-h" className="text-[1.15rem] font-bold">
          ซื้อแล้วเกิดอะไรขึ้น
        </h2>
        <ol className="mt-3 grid gap-3 text-[15px] sm:grid-cols-3 sm:gap-6">
          {["เขียนบรีฟเดียว ใช้กับทุกคลิปในแพ็ก", "ชวนครีเอเตอร์ หรือเปิดรับสมัคร แล้วกดจ้างคนที่ชอบ ทีละคลิป", "ตรวจร่างทุกคลิปก่อนรับไฟล์ ถ้างานถูกยกเลิก คลิปนั้นกลับเข้าแพ็ก"].map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className="tnum text-[1.15rem] font-bold leading-snug">{i + 1}</span>
              <span className="min-w-0 text-ink-2">{t}</span>
            </li>
          ))}
        </ol>
      </section>

      {started.length > 0 && (
        <section className="mt-10" aria-labelledby="mine-h">
          <h2 id="mine-h" className="text-[1.15rem] font-bold">
            แพ็กที่ใช้อยู่
          </h2>
          <ul className="mt-3 divide-y divide-line-2 rounded-[16px] border border-line bg-white">
            {started.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <span className="flex min-w-0 items-start gap-2.5">
                  <Mark kind={o.status === "completed" ? "tick" : "now"} className="mt-0.5" />
                  <span>
                    <span className="block text-[15px] font-semibold">{nameOf(o)}</span>
                    <span className="block text-[13.5px] text-ink-2">
                      ใช้ไป{" "}
                      <span className="tnum">
                        {o.clipsUsed} จาก {o.clipsTotal}
                      </span>{" "}
                      คลิป · ซื้อเมื่อ {thDate(o.createdAt)}
                    </span>
                  </span>
                </span>
                <ButtonLink href={`/employer/campaigns?id=${o.campaignId}`} variant="line" size="sm" className="h-10 px-4">
                  เปิดแคมเปญ
                </ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

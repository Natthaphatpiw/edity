"use client";

/** /employer/packs: clips paid for up front. Buy a pack, write one brief, hire until the clips run out. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApi } from "@/lib/api/hooks";
import { usePages, type More } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { PaymentCatalog, UgcPackDef, UgcPackOrder } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { LoadMore } from "@/components/ui/LoadMore";
import { Dash } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

export function UgcPacksPage() {
  const userId = useSession((s) => s.user?.id);
  const { data, error, reload, more } = usePages<UgcPackOrder, { packs: UgcPackDef[] }>("/v1/employer/packs", [userId]);
  return (
    <Page>
      <PageHead title="แพ็กคลิปเหมา" sub="จ่ายครั้งเดียว ได้คลิปไปยิงแอดตามจำนวน เขียนบรีฟเดียวแล้วเลือกครีเอเตอร์เองทุกคลิป" />
      <div className="mt-5 md:mt-6">
        {data ? (
          <Body orders={data.items} packs={data.packs} more={more} reload={reload} />
        ) : error ? (
          <Empty
            icon="layers"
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

function Body({ orders, packs, more, reload }: { orders: UgcPackOrder[]; packs: UgcPackDef[]; more: More; reload: () => void }) {
  const router = useRouter();
  const openCheckout = useCheckout((s) => s.openCheckout);
  const catalog = useApi<PaymentCatalog>("/v1/payments/catalog");
  const [done, setDone] = useState(false);
  const closed = catalog.data?.mode === "closed";
  const nameOf = (o: UgcPackOrder) => packs.find((p) => p.id === o.packId)?.name ?? "แพ็กคลิป";
  // a pack that is paid but has no brief yet is the next thing to do
  const waiting = orders.filter((o) => !o.campaignId);
  const started = orders.filter((o) => o.campaignId);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
      {(waiting.length > 0 || done) && (
        <section aria-label="แพ็กที่พร้อมเริ่ม" aria-live="polite" className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {done && waiting.length === 0 && <p className="rounded-2xl bg-good-tint px-4 py-3 font-medium">รับชำระแล้ว กำลังเปิดแพ็กให้</p>}
          {waiting.length > 0 && (
            <Card as="div" tone="sky" className="divide-y divide-[#c6dcf1]">
              {waiting.map((o, i) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="text-xl font-semibold">{nameOf(o)} พร้อมใช้แล้ว</p>
                    <p className="mt-0.5 text-n-700">เขียนบรีฟเพื่อเริ่มหาครีเอเตอร์ ซื้อเมื่อ {thDate(o.createdAt)}</p>
                  </div>
                  <Button variant={i === 0 ? "ink" : "line"} onClick={() => router.push(`/employer/campaigns?pack=${o.id}`)}>
                    เขียนบรีฟ
                  </Button>
                </div>
              ))}
            </Card>
          )}
          {started.length === 0 && <LoadMore more={more} unit="แพ็ก" className="mt-1" />}
        </section>
      )}

      {started.length > 0 && (
        <Card aria-labelledby="mine-h">
          <CardHead
            id="mine-h"
            title={
              <>
                แพ็กที่ใช้อยู่ <span className="tnum font-normal text-ink-2">{more.total - waiting.length}</span>
              </>
            }
          />
          <ul className="-mb-2 mt-1.5 divide-y divide-line-2">
            {started.map((o) => (
              <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2.5 py-3.5 @2xl:grid-cols-[minmax(0,1fr)_14rem_auto]">
                <span className="min-w-0">
                  <span className="block font-medium">{nameOf(o)}</span>
                  <span className="block text-sm text-ink-2">ซื้อเมื่อ {thDate(o.createdAt)}</span>
                </span>
                <span className="@max-2xl:order-last @max-2xl:col-span-2">
                  <span className="block text-sm text-ink-2">
                    ใช้ไป{" "}
                    <span className="tnum font-medium text-ink">
                      {o.clipsUsed} จาก {o.clipsTotal}
                    </span>{" "}
                    คลิป
                  </span>
                  <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-n-200">
                    <span className="block h-full rounded-full bg-ink" style={{ width: `${Math.min(100, (o.clipsUsed / Math.max(1, o.clipsTotal)) * 100)}%` }} />
                  </span>
                </span>
                <ButtonLink href={`/employer/campaigns?id=${o.campaignId}`} variant="line" size="sm">
                  เปิดแคมเปญ
                </ButtonLink>
              </li>
            ))}
          </ul>
          <LoadMore more={more} unit="แพ็ก" />
        </Card>
      )}

      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 @2xl:grid-cols-2">
        {packs.map((p, i) => (
          <Card as="li" key={p.id} className="flex flex-col">
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2.5">
              <span className="tnum text-4xl font-semibold">{baht(p.priceThb)}</span>
              <span className="tnum text-ink-2">ตกคลิปละ {baht(p.perClipThb)}</span>
            </p>
            <ul className="mt-4 grid flex-1 content-start gap-2 border-t border-line-2 pt-4">
              {p.includes.map((t) => (
                <li key={t} className="flex gap-2.5">
                  <Dash />
                  <span className="min-w-0">{t}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink-2">
              ครีเอเตอร์ได้รับข้อเสนอคลิปละ <span className="tnum">{baht(p.creatorThb)}</span>
            </p>
            <Button
              className="mt-3 w-full"
              variant={waiting.length || i > 0 ? "line" : "ink"}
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
          </Card>
        ))}
      </ul>
      <p className="max-w-[78ch] px-1 text-sm text-ink-2 sm:px-2">
        {closed
          ? "ตอนนี้ยังไม่เปิดรับชำระเงิน ระหว่างนี้สร้างแคมเปญแบบปกติได้"
          : "ได้ไฟล์คลิปไปใช้เอง ไม่รวมการโพสต์ลงช่องของครีเอเตอร์ ราคานี้รวมค่าบริการแล้ว ไม่ใช่รายเดือน"}
      </p>

      <Card aria-labelledby="how-h">
        <CardHead id="how-h" title="ซื้อแล้วเกิดอะไรขึ้น" />
        <ol className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3.5 @2xl:grid-cols-3">
          {["เขียนบรีฟเดียว ใช้กับทุกคลิปในแพ็ก", "ชวนครีเอเตอร์ หรือเปิดรับสมัคร แล้วกดจ้างคนที่ชอบ ทีละคลิป", "ตรวจร่างทุกคลิปก่อนรับไฟล์ ถ้างานถูกยกเลิก คลิปนั้นกลับเข้าแพ็ก"].map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-n-100 text-sm font-semibold">{i + 1}</span>
              <span className="min-w-0 pt-0.5">{t}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

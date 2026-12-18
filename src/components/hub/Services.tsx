"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { MARKET_CATEGORIES, type HubOverview, type PaymentCatalog, type Service } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { SERVICE_STATUS } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, Tag } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { Mark } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Empty } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Removed, RemovedTag } from "@/components/safety/Removed";
import { myFeePct } from "./finance/rates";

const MAX = 12;

export function ServiceList() {
  const { data, error, setData } = useApi<{ items: Service[] }>("/v1/hub/services");
  const { data: o } = useApi<HubOverview>("/v1/hub/overview");
  const user = useSession((s) => s.user);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const items = data?.items;
  const profileOpen = o?.profile.status === "published";

  const act = async (s: Service, body: { publish?: boolean; status?: "paused" | "draft" } | "delete") => {
    setBusy(s.id);
    setErr(null);
    try {
      if (body === "delete") {
        await api(`/v1/hub/services/${s.id}`, { method: "DELETE" });
        setData({ items: (items ?? []).filter((x) => x.id !== s.id) });
      } else {
        const { service } = await api<{ service: Service }>(`/v1/hub/services/${s.id}`, { method: "PUT", body });
        setData({ items: (items ?? []).map((x) => (x.id === s.id ? service : x)) });
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "ทำรายการไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  };

  return (
    <Page>
      <PageHead
        title="บริการที่ขาย"
        sub={`ตั้งแพ็กเกจและราคาไว้ นายจ้างสั่งได้เลยแล้วจ่ายผ่าน Safe Pay Edity หักค่าบริการ ${myFeePct(user)}% จากยอดที่คุณตั้งเมื่องานจบ`}
        action={
          items && items.length > 0 && items.length < MAX ? (
            <ButtonLink href="/hub/services/new">
              <Plus size={17} /> ลงบริการใหม่
            </ButtonLink>
          ) : undefined
        }
      />

      {o && !profileOpen && (
        <p className="mt-5 flex flex-wrap items-center gap-x-3 rounded-2xl bg-warn-tint px-4 py-1.5 text-[0.9375rem]">
          <span className="py-1.5">โปรไฟล์ของคุณยังเป็นฉบับร่าง บริการจะขึ้นให้นายจ้างเห็นเมื่อเปิดโปรไฟล์แล้ว</span>
          <Link href="/hub/profile" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
            ไปเปิดโปรไฟล์
          </Link>
        </p>
      )}
      <Problem className="mt-5">{err ?? error}</Problem>

      <div className="mt-5">
        {!items ? (
          !error && <div className="h-64 animate-pulse rounded-3xl bg-ink/5" aria-busy />
        ) : items.length === 0 ? (
          <Empty
            icon="store"
            title="ยังไม่มีบริการ"
            action={
              <ButtonLink href="/hub/services/new">
                <Plus size={17} /> ลงบริการแรก
              </ButtonLink>
            }
          >
            บริการคือสิ่งที่คุณรับทำเป็นประจำ เช่น รีวิวสินค้า 1 คลิป ตั้งราคาและวันส่งไว้ครั้งเดียว ไม่ต้องตอบคำถามเรื่องราคาซ้ำทุกครั้ง
          </Empty>
        ) : (
          <Card as="div" className="!py-1.5 sm:!py-2">
            <ul className="divide-y divide-line-2">
              {items.map((s) => {
                const st = SERVICE_STATUS[s.status];
                const from = s.packages.length ? Math.min(...s.packages.map((p) => p.price)) : 0;
                const working = busy === s.id;
                const removed = !!s.removedAt;
                const live = s.status === "published" && !removed;
                // what was taken down cannot be edited: its name opens the page as it was
                const href = removed ? `/hire/services/${s.id}` : `/hub/services/${s.id}`;
                return (
                  <li key={s.id} className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-4 gap-y-3 py-4 @2xl:grid-cols-[148px_minmax(0,1fr)] @2xl:gap-x-5">
                    <Link href={href} className={cn("grid aspect-[4/3] w-full place-items-center self-start overflow-hidden rounded-2xl bg-n-100 @2xl:row-span-2", !live && "opacity-70")} tabIndex={-1} aria-hidden>
                      {s.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
                        <img src={s.cover} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Duo name="store" size={30} />
                      )}
                    </Link>
                    <div className="flex min-w-0 flex-col gap-x-6 gap-y-1.5 @lg:flex-row @lg:items-start @lg:justify-between">
                      <div className="min-w-0">
                        <Link href={href} className="line-clamp-2 text-lg font-medium hover:text-sky-deep">
                          {s.title}
                        </Link>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                          {removed ? (
                            <RemovedTag />
                          ) : (
                            <Tag tone={live ? "good" : "plain"}>
                              <Mark kind={st.mark} className="!size-3.5" />
                              {st.label}
                            </Tag>
                          )}
                          <Facts as="span" className="tnum">
                            {MARKET_CATEGORIES[s.category]}
                            {s.orders > 0 ? `ขายแล้ว ${s.orders} ครั้ง` : "ยังไม่มีออเดอร์"}
                          </Facts>
                        </div>
                      </div>
                      <p className="shrink-0 @lg:text-right">
                        <span className="text-sm text-ink-2">เริ่มต้น </span>
                        <span className="tnum text-lg font-semibold">{baht(from)}</span>
                      </p>
                    </div>
                    <div className="col-span-2 flex flex-wrap items-center gap-2 @2xl:col-span-1 @2xl:col-start-2">
                      {confirm === s.id ? (
                        <>
                          <span className="mr-1 text-sm">ลบบริการนี้?</span>
                          <Button size="sm" variant="delete" disabled={working} onClick={() => void act(s, "delete")}>
                            ลบ
                          </Button>
                          <Button size="sm" variant="quiet" onClick={() => setConfirm(null)}>
                            ไม่ลบ
                          </Button>
                        </>
                      ) : (
                        <>
                          {removed && <Removed what="service" />}
                          {!live && !removed && (
                            <Button size="sm" disabled={working || !profileOpen} title={profileOpen ? undefined : "เปิดโปรไฟล์ก่อน แล้วค่อยเปิดขาย"} onClick={() => void act(s, { publish: true })}>
                              เปิดขาย
                            </Button>
                          )}
                          {!removed && (
                            <ButtonLink size="sm" variant="line" href={href}>
                              แก้ไข
                            </ButtonLink>
                          )}
                          {live && (
                            <Button size="sm" variant="line" disabled={working} onClick={() => void act(s, { status: "paused" })}>
                              ปิดการขายชั่วคราว
                            </Button>
                          )}
                          {s.orders === 0 && (
                            <Button size="sm" variant="quiet" onClick={() => setConfirm(s.id)}>
                              ลบ
                            </Button>
                          )}
                          {live && (
                            <Link href={`/hire/services/${s.id}`} className="inline-flex min-h-11 items-center gap-1 px-1 text-sm text-sky-deep hover:text-ink hover:underline @2xl:ml-auto">
                              ดูหน้าขาย <ArrowUpRight size={15} />
                            </Link>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {items && items.length >= MAX && <p className="mt-3 px-1 text-sm text-ink-2">ลงบริการได้สูงสุด {MAX} รายการ ลบหรือรวมรายการที่ไม่ใช้ก่อนเพิ่มใหม่</p>}
      </div>
      {profileOpen && items?.some((s) => s.status === "published" && !s.removedAt) && <Boost />}
    </Page>
  );
}

/** paid: the profile comes up first in search for a while. Shown only where this server sells it. */
function Boost() {
  const { data } = useApi<PaymentCatalog>("/v1/payments/catalog");
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [bought, setBought] = useState(false);
  const a = data && data.mode !== "closed" ? data.addons.find((x) => x.kind === "profile_boost") : undefined;
  if (!a) return null;
  return (
    <Card tone="sky" aria-labelledby="boost-h" className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 md:mt-5">
      <div className="min-w-0 flex-1 basis-[300px]">
        <h2 id="boost-h" className="text-xl font-semibold">
          ให้นายจ้างเห็นโปรไฟล์ก่อน {a.days} วัน
        </h2>
        <p className="mt-1 max-w-[60ch] text-n-700">
          {bought ? `ดันโปรไฟล์แล้ว ขึ้นก่อนในหน้าหาครีเอเตอร์ไปอีก ${a.days} วัน` : "โปรไฟล์ขึ้นก่อนในหน้าหาครีเอเตอร์ พร้อมป้าย โปรโมต ซื้อซ้ำระหว่างนั้นจะต่อวันให้"}
        </p>
      </div>
      <Button variant="line" onClick={() => openCheckout({ kind: "profile_boost", heading: `ดันโปรไฟล์ ${a.days} วัน`, onSuccess: () => setBought(true) })}>
        ดันโปรไฟล์ {baht(a.priceThb)}
      </Button>
    </Card>
  );
}

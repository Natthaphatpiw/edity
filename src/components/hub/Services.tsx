"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, Store } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { MARKET_CATEGORIES, type HubOverview, type PaymentCatalog, type Service } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { SERVICE_STATUS } from "@/lib/market/labels";
import { baht, cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Empty } from "@/components/workspace/form";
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
        <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] bg-warn-tint px-4 py-3 text-[14.5px]">
          <span>โปรไฟล์ของคุณยังเป็นฉบับร่าง บริการจะขึ้นให้นายจ้างเห็นเมื่อเปิดโปรไฟล์แล้ว</span>
          <Link href="/hub/profile" className="font-semibold underline underline-offset-4">
            ไปเปิดโปรไฟล์
          </Link>
        </p>
      )}
      {(error || err) && <p className="mt-5 text-[14.5px] text-bad">{err ?? error}</p>}

      <div className="mt-7">
        {!items ? (
          <div className="grid gap-3" aria-busy>
            {[0, 1].map((i) => (
              <div key={i} className="h-[92px] animate-pulse rounded-[16px] bg-n-50" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Empty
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
          <ul className="divide-y divide-line-2 border-y border-line-2">
            {items.map((s) => {
              const st = SERVICE_STATUS[s.status];
              const from = s.packages.length ? Math.min(...s.packages.map((p) => p.price)) : 0;
              const working = busy === s.id;
              return (
                <li key={s.id} className="grid gap-x-5 gap-y-3 py-4 sm:grid-cols-[84px_minmax(0,1fr)_auto] sm:items-center">
                  <Link href={`/hub/services/${s.id}`} className="hidden aspect-[4/3] w-[84px] place-items-center overflow-hidden rounded-[10px] bg-n-100 text-n-400 sm:grid" tabIndex={-1} aria-hidden>
                    {s.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
                      <img src={s.cover} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Store size={22} strokeWidth={1.6} />
                    )}
                  </Link>
                  <div className="min-w-0">
                    <Link href={`/hub/services/${s.id}`} className="block truncate text-[16px] font-semibold hover:text-sky-deep">
                      {s.title}
                    </Link>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2">
                      <span className={cn("inline-flex items-center gap-1.5", s.status === "published" && "text-ink")}>
                        <Mark kind={st.mark} className={cn("h-[17px] w-[17px]", s.status === "published" ? "text-good" : "text-n-500")} />
                        {st.label}
                      </span>
                      <span>{MARKET_CATEGORIES[s.category]}</span>
                      <span className="tnum">เริ่มต้น {baht(from)}</span>
                      <span className="tnum">{s.orders > 0 ? `ขายแล้ว ${s.orders} ครั้ง` : "ยังไม่มีออเดอร์"}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {confirm === s.id ? (
                      <>
                        <span className="text-[14px] text-ink-2">ลบบริการนี้?</span>
                        <Button size="sm" variant="danger" disabled={working} onClick={() => void act(s, "delete")}>
                          ลบ
                        </Button>
                        <Button size="sm" variant="quiet" onClick={() => setConfirm(null)}>
                          ไม่ลบ
                        </Button>
                      </>
                    ) : (
                      <>
                        {s.status === "published" ? (
                          <>
                            <Link href={`/hire/services/${s.id}`} className="inline-flex min-h-10 items-center gap-1 px-1 text-[14px] font-medium text-sky-deep hover:underline">
                              ดูหน้าขาย <ArrowUpRight size={14} />
                            </Link>
                            <Button size="sm" variant="line" disabled={working} onClick={() => void act(s, { status: "paused" })}>
                              ปิดการขายชั่วคราว
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            disabled={working || !profileOpen}
                            title={profileOpen ? undefined : "เปิดโปรไฟล์ก่อน แล้วค่อยเปิดขาย"}
                            onClick={() => void act(s, { publish: true })}
                          >
                            เปิดขาย
                          </Button>
                        )}
                        <ButtonLink size="sm" variant="line" href={`/hub/services/${s.id}`}>
                          แก้ไข
                        </ButtonLink>
                        {s.orders === 0 && (
                          <Button size="sm" variant="quiet" onClick={() => setConfirm(s.id)}>
                            ลบ
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {items && items.length >= MAX && <p className="mt-4 text-[14px] text-ink-2">ลงบริการได้สูงสุด {MAX} รายการ ลบหรือรวมรายการที่ไม่ใช้ก่อนเพิ่มใหม่</p>}
      </div>
      {profileOpen && items?.some((s) => s.status === "published") && <Boost />}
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
    <section aria-labelledby="boost-h" className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[16px] border border-line px-5 py-5">
      <div className="min-w-0 flex-1 basis-[300px]">
        <h2 id="boost-h" className="text-[1.05rem] font-bold">
          ให้นายจ้างเห็นโปรไฟล์ก่อน {a.days} วัน
        </h2>
        <p className="mt-1 max-w-[60ch] text-[14.5px] text-ink-2">
          {bought ? `ดันโปรไฟล์แล้ว ขึ้นก่อนในหน้าหาครีเอเตอร์ไปอีก ${a.days} วัน` : "โปรไฟล์ขึ้นก่อนในหน้าหาครีเอเตอร์ พร้อมป้าย โปรโมต ซื้อซ้ำระหว่างนั้นจะต่อวันให้"}
        </p>
      </div>
      <Button variant="line" onClick={() => openCheckout({ kind: "profile_boost", heading: `ดันโปรไฟล์ ${a.days} วัน`, onSuccess: () => setBought(true) })}>
        ดันโปรไฟล์ {baht(a.priceThb)}
      </Button>
    </section>
  );
}

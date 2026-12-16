"use client";

/**
 * /employer: for a new employer, the three things Edity needs to know, asked in place;
 * afterwards what waits for them, the campaigns that are running, then the ways to find people.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { Campaign, EmployerKind, EmployerOverview, EmployerProfile, MarketCategory, Order } from "@/lib/api/types";
import { Button } from "@/components/ui/Button";
import { Card, CardHead, MoreLink, Row, Tag } from "@/components/ui/Card";
import type { DuoName } from "@/components/ui/Duo";
import { Chips, Empty, Field, inputClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { BriefBox } from "./Brief";
import { CampaignLine } from "./CampaignLine";
import { PRODUCT_OPTIONS, KIND_OPTIONS } from "./controls";
import { nextOf } from "./Orders";

type Mine = { employer?: EmployerProfile };

export function EmployerHome() {
  const { data, error, reload, setData } = useApi<Mine>("/v1/employer/profile");

  if (error && !data)
    return (
      <Page narrow>
        <PageHead title="สำหรับนายจ้าง" />
        <div className="mt-5 md:mt-6">
          <Empty
            icon="store"
            title="โหลดข้อมูลนายจ้างไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        </div>
      </Page>
    );
  if (!data)
    return (
      <Page narrow>
        <div aria-busy="true" aria-label="กำลังโหลด">
          <div className="h-11 w-56 animate-pulse rounded-2xl bg-ink/5" />
          <div className="card mt-6 grid gap-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-13 animate-pulse rounded-2xl bg-ink/5" />
            ))}
          </div>
        </div>
      </Page>
    );
  if (!data.employer) return <Start onDone={(employer) => setData({ employer })} />;
  return <Desk employer={data.employer} />;
}

/* ---------------- first visit: who is hiring ---------------- */
function Start({ onDone }: { onDone: (e: EmployerProfile) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<EmployerKind>("shop");
  const [categories, setCategories] = useState<MarketCategory[]>([]);
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) {
      setNameError("ใส่ชื่อร้านหรือแบรนด์ อย่างน้อย 2 ตัวอักษร");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ employer: EmployerProfile }>("/v1/employer/profile", { method: "PUT", body: { name: name.trim(), kind, categories } });
      onDone(r.employer);
    } catch (er) {
      setError((er as Error).message);
      setBusy(false);
    }
  };

  return (
    <Page narrow>
      <PageHead title="เริ่มจากบอกว่าใครเป็นคนจ้าง" sub="ครีเอเตอร์จะเห็นชื่อนี้บนประกาศงานของคุณ ใช้เวลาไม่ถึงนาที ข้อมูลที่เหลือกลับมาเติมทีหลังได้ในหน้าข้อมูลนายจ้าง" />
      <form onSubmit={submit} noValidate className="card mt-5 grid gap-6 md:mt-6">
        <Field label="ชื่อร้านหรือแบรนด์" error={nameError}>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(null);
            }}
            maxLength={60}
            autoComplete="organization"
            aria-invalid={!!nameError}
            placeholder="เช่น สบู่บ้านสวน"
            className={inputClass}
          />
        </Field>
        <div>
          <p className="text-sm font-medium">ประเภท</p>
          <div className="mt-1.5">
            <Chips options={KIND_OPTIONS} value={[kind]} onChange={(v) => setKind(v[0] ?? kind)} single label="ประเภทนายจ้าง" />
          </div>
        </div>
        <div>
          <p className="flex items-baseline gap-2">
            <span className="text-sm font-medium">หมวดสินค้า</span>
            <span className="text-xs text-muted">ไม่บังคับ เลือกได้ไม่เกิน 4</span>
          </p>
          <div className="mt-1.5">
            <Chips options={PRODUCT_OPTIONS} value={categories} onChange={setCategories} max={4} label="หมวดสินค้า" />
          </div>
        </div>
        <Problem>{error}</Problem>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-2 pt-5">
          <Button type="submit" disabled={busy}>
            {busy ? "กำลังบันทึก" : "เริ่มใช้งาน"}
          </Button>
          <Link href="/employer/find" className="inline-flex min-h-11 items-center text-sky-deep hover:text-ink hover:underline">
            ข้ามไปหาครีเอเตอร์ก่อน
          </Link>
          <p className="basis-full text-sm text-ink-2">ยังไม่กรอกก็ค้นหาและเก็บรายชื่อครีเอเตอร์ได้ ชื่อนี้จำเป็นตอนลงประกาศงานเท่านั้น</p>
        </div>
      </form>
    </Page>
  );
}

/* ---------------- every visit after: what waits, what is running, then finding people ---------------- */
interface Waiting {
  key: string;
  icon: DuoName;
  title: string;
  /** the creator an order is with: several orders of one campaign share a title */
  who?: string;
  text: string;
  href: string;
  /** how many, when one line stands for several */
  n?: number;
}
/** orders named one by one before the rest go behind a link */
const ORDERS_SHOWN = 4;
const ORDER_ICON: Partial<Record<Order["status"], DuoName>> = { awaiting_payment: "wallet", draft_submitted: "play", posted: "screen" };

/** everything the work is waiting on the employer for, most pressing first */
function waitingOf(o: EmployerOverview, orders: Order[] | null, campaigns: Campaign[]): Waiting[] {
  const mine = orders?.filter((x) => nextOf(x).mine) ?? null;
  const left = mine ? mine.length - ORDERS_SHOWN : 0;
  return [
    ...(mine ?? []).slice(0, ORDERS_SHOWN).map((x) => ({ key: x.id, icon: ORDER_ICON[x.status] ?? "box", title: x.title, who: x.creatorName, text: nextOf(x).text, href: `/orders/${x.id}` })),
    ...(left > 0 ? [{ key: "more", icon: "receipt" as const, title: "ออเดอร์อื่นที่รอคุณ", text: "รอชำระ ตรวจร่าง หรือยืนยันโพสต์", href: "/employer/orders", n: left }] : []),
    // the list did not load: the count alone still says that work is waiting
    ...(!mine && o.ordersToDo > 0 ? [{ key: "orders", icon: "receipt" as const, title: "ออเดอร์รอคุณ", text: "รอชำระ ตรวจร่าง หรือยืนยันโพสต์ งานจะเดินต่อเมื่อคุณตอบ", href: "/employer/orders", n: o.ordersToDo }] : []),
    ...(o.proposalsNew > 0 ? [{ key: "offers", icon: "chat" as const, title: "ข้อเสนอใหม่", text: "ครีเอเตอร์บอกราคาและวันส่งงานมาแล้ว เลือกคนที่ชอบได้เลย", href: "/employer/jobs", n: o.proposalsNew }] : []),
    // a campaign with people on its list but nobody hired yet
    ...campaigns
      .filter((c) => c.status !== "completed" && (c.memberCount ?? 0) > 0 && !c.hiredCount)
      .map((c) => ({ key: c.id, icon: "users" as const, title: `“${c.title}” ยังไม่ได้จ้างใคร`, text: `มีครีเอเตอร์ในรายชื่อ ${c.memberCount} คน เปิดดูว่าใครพร้อมรับงานแล้ว`, href: `/employer/campaigns?id=${c.id}` })),
  ];
}

function Desk({ employer }: { employer: EmployerProfile }) {
  const userId = useSession((s) => s.user?.id);
  const { data: o, error, reload } = useApi<EmployerOverview>("/v1/employer/overview");
  const camps = useApi<{ items: Campaign[] }>("/v1/employer/campaigns");
  const list = useApi<Order[] | { items: Order[] }>("/v1/market/orders");
  const orders = (Array.isArray(list.data) ? list.data : (list.data?.items ?? null))?.filter((x) => x.buyerId === userId) ?? null;
  const running = camps.data?.items.filter((c) => c.status !== "completed") ?? [];
  // wait for the order list too, so a line about "3 orders" is not swapped for three lines a moment later
  const ready = !!o && (!!orders || !!list.error);
  const waiting = ready ? waitingOf(o, orders, running) : [];
  const lines: { n: number; text: string; unit: string; href: string }[] = o
    ? [
        { n: o.ordersActive, text: "ออเดอร์ที่กำลังเดินอยู่", unit: "รายการ", href: "/employer/orders" },
        { n: running.length, text: "แคมเปญที่เปิดอยู่", unit: "แคมเปญ", href: "/employer/campaigns" },
        { n: o.jobsOpen, text: "ประกาศที่เปิดรับข้อเสนอ", unit: "ประกาศ", href: "/employer/jobs" },
        { n: o.saved, text: "ครีเอเตอร์ที่เก็บไว้", unit: "คน", href: "/employer/saved" },
      ].filter((l) => l.n > 0)
    : [];

  return (
    <Page>
      <PageHead title={employer.name} />
      {error && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Problem className="min-w-0 flex-1 basis-72">โหลดงานที่ค้างอยู่ไม่ได้ {error}</Problem>
          <Button variant="line" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      )}

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-6 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="@container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
          {!ready && !error ? (
            <div className="card grid gap-2.5" aria-busy="true" aria-label="กำลังโหลด">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-13 animate-pulse rounded-2xl bg-ink/5" />
              ))}
            </div>
          ) : (
            waiting.length > 0 && (
              <Card aria-labelledby="todo-h">
                <CardHead id="todo-h" title="รอคุณอยู่" action={orders && orders.length > 0 ? <MoreLink href="/employer/orders">ออเดอร์ทั้งหมด</MoreLink> : undefined} />
                <ul className="-mb-2 mt-1.5 divide-y divide-line-2">
                  {waiting.map((w) => (
                    <li key={w.key} className="py-0.5">
                      <Row
                        icon={w.icon}
                        title={
                          <>
                            {w.title}
                            {w.who && <span className="font-normal text-ink-2"> กับ {w.who}</span>}
                          </>
                        }
                        sub={w.text}
                        href={w.href}
                        right={
                          w.n ? (
                            <Tag tone="alert" className="tnum min-w-7 justify-center !text-sm">
                              {w.n}
                            </Tag>
                          ) : undefined
                        }
                      />
                    </li>
                  ))}
                </ul>
              </Card>
            )
          )}

          {running.length > 0 && (
            <Card aria-labelledby="run-h">
              <CardHead id="run-h" title="แคมเปญที่เปิดอยู่" action={<MoreLink href="/employer/campaigns" />} />
              <ul className="-mb-2 mt-1.5 divide-y divide-line-2">
                {running.map((c) => (
                  <li key={c.id} className="py-0.5">
                    <CampaignLine c={c} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card aria-labelledby="brief-h">
            <CardHead
              id="brief-h"
              title={waiting.length || running.length ? "หาครีเอเตอร์คนต่อไป" : "เริ่มจากเล่าว่าอยากได้คลิปแบบไหน"}
              sub="AI เลือกครีเอเตอร์ให้ไม่เกิน 5 คน พร้อมเหตุผล"
            />
            <div className="mt-4">
              <BriefBox compact />
            </div>
          </Card>
        </div>

        <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @2xl:grid-cols-2 @4xl:grid-cols-[minmax(0,1fr)]">
          <Card aria-labelledby="ways-h">
            <CardHead id="ways-h" title="จ้างแบบอื่น" />
            <div className="-mb-2 mt-1.5 divide-y divide-line-2">
              <Row icon="megaphone" title="ลงประกาศรอข้อเสนอ" href="/employer/jobs/new" />
              <Row icon="users" title="จ้างหลายคนในแคมเปญเดียว" href="/employer/campaigns?new=1" />
              <Row icon="layers" title="ซื้อคลิปเหมาเป็นแพ็ก" href="/employer/packs" />
            </div>
          </Card>

          {lines.length > 0 && (
            <Card aria-labelledby="now-h">
              <CardHead id="now-h" title="ภาพรวมตอนนี้" />
              <div className="-mb-2 mt-1.5 divide-y divide-line-2">
                {lines.map((l) => (
                  <Row
                    key={l.text}
                    title={l.text}
                    href={l.href}
                    className="!min-h-12 !py-2.5 [&_span]:font-normal"
                    right={
                      <span className="text-sm text-ink-2">
                        <Num>{l.n}</Num> {l.unit}
                      </span>
                    }
                  />
                ))}
              </div>
            </Card>
          )}
        </aside>
      </div>
    </Page>
  );
}

const Num = ({ children }: { children: ReactNode }) => <b className="tnum text-base font-semibold text-ink">{children}</b>;

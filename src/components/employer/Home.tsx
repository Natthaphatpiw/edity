"use client";

/**
 * /employer: for a new employer, the three things Edity needs to know, asked in place;
 * afterwards the one thing to do next, the brief box, and where everything stands.
 */
import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { Campaign, EmployerKind, EmployerOverview, EmployerProfile, MarketCategory } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark, type MarkKind } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Chips, Empty, Field, inputClass } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { BriefBox } from "./Brief";
import { PRODUCT_OPTIONS, KIND_OPTIONS } from "./controls";

type Mine = { employer?: EmployerProfile };

export function EmployerHome() {
  const { data, error, reload, setData } = useApi<Mine>("/v1/employer/profile");

  if (error && !data)
    return (
      <Page narrow>
        <PageHead title="สำหรับนายจ้าง" />
        <div className="mt-8">
          <Empty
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
        <div className="h-9 w-56 animate-pulse rounded-[10px] bg-n-100" />
        <div className="mt-8">
          <ListSkeleton rows={3} />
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
      <form onSubmit={submit} noValidate className="mt-8 grid gap-6">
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
          <p className="text-[14px] font-semibold">ประเภท</p>
          <div className="mt-1.5">
            <Chips options={KIND_OPTIONS} value={[kind]} onChange={(v) => setKind(v[0] ?? kind)} single label="ประเภทนายจ้าง" />
          </div>
        </div>
        <div>
          <p className="flex items-baseline gap-2">
            <span className="text-[14px] font-semibold">หมวดสินค้า</span>
            <span className="text-[12.5px] text-muted">ไม่บังคับ เลือกได้ไม่เกิน 4</span>
          </p>
          <div className="mt-1.5">
            <Chips options={PRODUCT_OPTIONS} value={categories} onChange={setCategories} max={4} label="หมวดสินค้า" />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-[14px] text-bad">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" disabled={busy}>
            {busy ? "กำลังบันทึก" : "เริ่มใช้งาน"}
          </Button>
          <Link href="/employer/find" className="inline-flex min-h-10 items-center text-[14.5px] font-medium text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink hover:decoration-ink">
            ข้ามไปหาครีเอเตอร์ก่อน
          </Link>
        </div>
        <p className="max-w-[60ch] text-[13.5px] text-ink-2">ยังไม่กรอกก็ค้นหาและเก็บรายชื่อครีเอเตอร์ได้ ชื่อนี้จำเป็นตอนลงประกาศงานเท่านั้น</p>
      </form>
    </Page>
  );
}

/* ---------------- every visit after: the one next step, where things stand, then the brief ---------------- */
interface Step {
  title: string;
  text: string;
  go: string;
  href: string;
}

/** the most useful thing to do now; work that waits for the employer always comes first */
function nextStep(o: EmployerOverview, campaigns: Campaign[]): Step | null {
  if (o.ordersToDo > 0) return { title: `มี ${o.ordersToDo} ออเดอร์รอคุณ`, text: "รอชำระ ตรวจร่าง หรือยืนยันโพสต์ งานจะเดินต่อเมื่อคุณตอบ", go: "ไปที่ออเดอร์", href: "/employer/orders" };
  if (o.proposalsNew > 0) return { title: `มี ${o.proposalsNew} ข้อเสนอใหม่`, text: "ครีเอเตอร์บอกราคาและวันส่งงานมาแล้ว เลือกคนที่ชอบได้เลย", go: "ดูข้อเสนอ", href: "/employer/jobs" };
  // a campaign with people on its list but nobody hired yet
  const waiting = campaigns.find((c) => c.status !== "completed" && (c.memberCount ?? 0) > 0 && !c.hiredCount);
  if (waiting) return { title: `“${waiting.title}” ยังไม่ได้จ้างใคร`, text: `มีครีเอเตอร์ในรายชื่อ ${waiting.memberCount} คน เปิดดูว่าใครพร้อมรับงานแล้ว`, go: "เปิดแคมเปญ", href: `/employer/campaigns?id=${waiting.id}` };
  return null;
}

function Desk({ employer }: { employer: EmployerProfile }) {
  const { data: o, error, reload } = useApi<EmployerOverview>("/v1/employer/overview");
  const camps = useApi<{ items: Campaign[] }>("/v1/employer/campaigns");
  const items = camps.data?.items ?? [];
  const running = items.filter((c) => c.status !== "completed").length;
  const next = o ? nextStep(o, items) : null;
  const lines: { n: number; text: string; unit: string; href: string; mark: MarkKind | null }[] = o
    ? [
        { n: o.ordersActive, text: "ออเดอร์ที่กำลังเดินอยู่", unit: "รายการ", href: "/employer/orders", mark: "now" as const },
        { n: running, text: "แคมเปญที่เปิดอยู่", unit: "แคมเปญ", href: "/employer/campaigns", mark: "now" as const },
        { n: o.jobsOpen, text: "ประกาศที่เปิดรับข้อเสนอ", unit: "ประกาศ", href: "/employer/jobs", mark: "wait" as const },
        { n: o.saved, text: "ครีเอเตอร์ที่เก็บไว้", unit: "คน", href: "/employer/saved", mark: null },
      ].filter((l) => l.n > 0)
    : [];

  return (
    <Page>
      <PageHead title={employer.name} />

      <div className="mt-6 max-w-[820px]">
        {error ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-[14.5px] text-bad">
              โหลดงานที่ค้างอยู่ไม่ได้ {error}
            </p>
            <Button variant="line" size="sm" className="h-10" onClick={reload}>
              ลองอีกครั้ง
            </Button>
          </div>
        ) : !o ? (
          <div className="h-24 animate-pulse rounded-[16px] bg-n-100" aria-busy />
        ) : next ? (
          <section aria-label="สิ่งที่ควรทำต่อ" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[16px] border border-ink px-4 py-4 sm:px-5">
            <div className="flex min-w-0 flex-1 basis-[260px] items-start gap-3">
              <Mark kind="now" className="mt-1" />
              <div className="min-w-0">
                <h2 className="text-[1.15rem] font-bold leading-snug">{next.title}</h2>
                <p className="mt-0.5 text-[14.5px] text-ink-2">{next.text}</p>
              </div>
            </div>
            <ButtonLink href={next.href}>{next.go}</ButtonLink>
          </section>
        ) : null}
      </div>

      <section aria-labelledby="brief-h" className={next ? "mt-10 max-w-[820px]" : "max-w-[820px]"}>
        <h2 id="brief-h" className="text-[1.3rem] font-bold leading-tight">
          {next ? "หาครีเอเตอร์คนต่อไป" : "เริ่มจากเล่าว่าอยากได้คลิปแบบไหน"}
        </h2>
        <p className="mt-1 text-[14.5px] text-ink-2">AI เลือกครีเอเตอร์ให้ไม่เกิน 5 คน พร้อมเหตุผล</p>
        <div className="mt-4">
          <BriefBox compact />
        </div>
        <p className="mt-5 flex flex-wrap gap-x-5 text-[14.5px] text-ink-2">
          <span className="inline-flex min-h-10 items-center">หรือจะ</span>
          {(
            [
              ["ลงประกาศรอข้อเสนอ", "/employer/jobs/new"],
              ["จ้างหลายคนในแคมเปญเดียว", "/employer/campaigns?new=1"],
              ["ซื้อคลิปเหมาเป็นแพ็ก", "/employer/packs"],
            ] as const
          ).map(([t, href]) => (
            <Link key={href} href={href} className="inline-flex min-h-10 items-center font-medium text-ink underline decoration-n-300 underline-offset-4 hover:decoration-ink">
              {t}
            </Link>
          ))}
        </p>
      </section>

      {lines.length > 0 && (
        <section aria-labelledby="now-h" className="mt-10 max-w-[820px]">
          <h2 id="now-h" className="text-[1.15rem] font-bold leading-tight">
            ภาพรวมตอนนี้
          </h2>
          <ul className="mt-3 divide-y divide-line-2 rounded-[16px] border border-line bg-white">
            {lines.map((l) => (
              <li key={l.text}>
                <Link href={l.href} className="grid min-h-14 grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-n-50 sm:px-5">
                  {l.mark ? <Mark kind={l.mark} className={l.mark === "wait" ? "text-n-500" : undefined} /> : <Dash className="mx-auto mt-0" />}
                  <span className="min-w-0 text-[15px]">
                    {l.text} <b className="tnum font-bold">{l.n}</b> {l.unit}
                  </span>
                  <ChevronRight size={16} className="text-ink-2" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

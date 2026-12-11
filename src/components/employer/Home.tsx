"use client";

/**
 * /employer: for a new employer, the three things Edity needs to know, asked in place;
 * afterwards what is waiting for them, then the brief box as the main thing to do.
 */
import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { EmployerKind, EmployerOverview, EmployerProfile, MarketCategory } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark, type MarkKind } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Chips, Empty, Field, inputClass } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { BriefBox } from "./Brief";
import { CATEGORY_OPTIONS, KIND_OPTIONS } from "./controls";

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
            <Chips options={CATEGORY_OPTIONS} value={categories} onChange={setCategories} max={4} label="หมวดสินค้า" />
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

/* ---------------- every visit after: what waits, then the brief ---------------- */
function Desk({ employer }: { employer: EmployerProfile }) {
  const { data: o, error } = useApi<EmployerOverview>("/v1/employer/overview");
  // the first two need an answer from the employer; the other two are where things stand
  const all: { n: number; text: string; unit: string; go: string; href: string; mark: MarkKind | null }[] = o
    ? [
        { n: o.proposalsNew, text: "ข้อเสนอใหม่ที่ยังไม่ได้ตอบ", unit: "รายการ", go: "ดูข้อเสนอ", href: "/employer/jobs", mark: "now" },
        { n: o.ordersToDo, text: "ออเดอร์ที่รอคุณชำระ ตรวจร่าง หรือยืนยันโพสต์", unit: "รายการ", go: "ดูออเดอร์", href: "/employer/orders", mark: "now" },
        { n: o.jobsOpen, text: "ประกาศที่เปิดรับข้อเสนออยู่", unit: "ประกาศ", go: "ดูประกาศ", href: "/employer/jobs", mark: "wait" },
        { n: o.saved, text: "ครีเอเตอร์ที่เก็บไว้", unit: "คน", go: "ดูรายชื่อ", href: "/employer/saved", mark: null },
      ]
    : [];
  const lines = all.filter((l) => l.n > 0);

  return (
    <Page>
      <PageHead title={employer.name} sub="งานจ้างที่กำลังเดินอยู่ และทางเริ่มหาครีเอเตอร์คนต่อไป" />

      <section aria-labelledby="todo-h" className="mt-8 max-w-[820px]">
        <h2 id="todo-h" className="text-[1.15rem] font-bold leading-tight">
          งานของคุณตอนนี้
        </h2>
        <div className="mt-3">
          {error ? (
            <p className="text-[14.5px] text-ink-2">โหลดรายการที่ค้างอยู่ไม่ได้ {error}</p>
          ) : !o ? (
            <ListSkeleton rows={2} />
          ) : lines.length === 0 ? (
            <p className="flex items-start gap-2 text-[15px] text-ink-2">
              <Mark kind="tick" className="mt-0.5 text-good" />
              <span>ไม่มีอะไรค้าง ยังไม่มีข้อเสนอหรือออเดอร์ที่ต้องตอบ</span>
            </p>
          ) : (
            <ul className="divide-y divide-line-2 rounded-[16px] border border-line bg-white">
              {lines.map((l) => (
                <li key={l.text}>
                  <Link href={l.href} className="grid min-h-14 grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-n-50 sm:px-5">
                    {l.mark ? <Mark kind={l.mark} className={l.mark === "wait" ? "text-n-500" : undefined} /> : <Dash className="mx-auto mt-0" />}
                    <span className="min-w-0 text-[15px]">
                      {l.text} <b className="tnum font-bold">{l.n}</b> {l.unit}
                    </span>
                    <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[14px] font-medium text-ink-2">
                      <span className="max-sm:sr-only">{l.go}</span>
                      <ChevronRight size={16} aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="brief-h" className="mt-11 max-w-[820px]">
        <h2 id="brief-h" className="text-[1.3rem] font-bold leading-tight">
          ให้ AI ช่วยหาครีเอเตอร์
        </h2>
        <p className="mt-1 text-[14.5px] text-ink-2">ได้รายชื่อไม่เกิน 5 คน พร้อมคะแนนความเข้ากับงานและเหตุผล</p>
        <div className="mt-4">
          <BriefBox compact />
        </div>
      </section>

      <div className="mt-10 flex max-w-[820px] flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line-2 pt-6">
        <p className="max-w-[46ch] text-[14.5px] text-ink-2">หรือเล่างานครั้งเดียว แล้วให้ครีเอเตอร์ที่สนใจยื่นข้อเสนอพร้อมราคาเข้ามา ลงประกาศไม่มีค่าใช้จ่าย</p>
        <ButtonLink href="/employer/jobs/new" variant="line">
          ลงประกาศงาน
        </ButtonLink>
      </div>
    </Page>
  );
}

"use client";

/** /employer/plan: what the employer pays today, and what each plan changes. Every figure comes from the API. */
import { useState } from "react";
import { useApi } from "@/lib/api/hooks";
import type { EmployerPlanId, PaymentCatalog } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, Tag } from "@/components/ui/Card";
import { Dash } from "@/components/ui/Marks";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { PLAN_KIND, useEmployerPlan, type EmployerPlanState } from "./plan-state";
import { ListSkeleton } from "@/components/ui/Skeleton";

const ORDER: EmployerPlanId[] = ["free", "pro", "agency"];

export function EmployerPlanPage() {
  const { data, error, reload } = useEmployerPlan();
  return (
    <Page>
      <PageHead title="แพ็กเกจ" sub="ใช้ฟรีได้ตลอด แพ็กเกจแบบจ่ายเงินลดค่าบริการต่องานและเพิ่มจำนวนครีเอเตอร์ต่อแคมเปญ" />
      <div className="mt-5 md:mt-6">
        {data ? (
          <Body s={data} reload={reload} />
        ) : error ? (
          <Empty
            icon="crown"
            title="โหลดแพ็กเกจไม่ได้"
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

function Body({ s, reload }: { s: EmployerPlanState; reload: () => void }) {
  const openCheckout = useCheckout((x) => x.openCheckout);
  const catalog = useApi<PaymentCatalog>("/v1/payments/catalog");
  const [done, setDone] = useState<string | null>(null);
  const cur = s.plans[s.plan];
  const pro = s.plans.pro;
  const closed = catalog.data?.mode === "closed";
  /** given by an admin without an end date: there is nothing to renew or buy */
  const forever = s.plan !== "free" && !s.until;
  // the monthly spend at which the lower fee alone pays for Employer Pro
  const saved = s.plans.free.buyerFeePct - pro.buyerFeePct;
  const breakEven = saved > 0 ? Math.ceil((pro.priceThb * 100) / saved) : 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
      {done && (
        <p role="status" className="rounded-2xl bg-good-tint px-4 py-3 font-medium">
          {done}
        </p>
      )}
      <Card as="div">
        <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-4 @2xl:grid-cols-3 @2xl:divide-x @2xl:divide-line-2">
          <Figure k="แพ็กเกจตอนนี้" v={cur.name} sub={s.until ? `ใช้ได้ถึง ${thDate(s.until)}` : forever ? "ไม่มีวันหมดอายุ" : undefined} />
          <Figure k="AI Match เดือนนี้" v={cur.aiMatchesPerMonth < 0 ? `${s.matchesThisMonth} ครั้ง` : `${Math.min(s.matchesThisMonth, cur.aiMatchesPerMonth)} จาก ${cur.aiMatchesPerMonth} ครั้ง`} sub={cur.aiMatchesPerMonth < 0 ? "ไม่จำกัดจำนวนครั้ง" : undefined} />
          <Figure k="ค่าจ้างที่จ่ายใน 30 วัน" v={baht(s.monthlySpendThb)} sub={s.plan === "free" && s.proSavingsThb > 0 ? `${pro.name} จะลดค่าบริการได้ ${baht(s.proSavingsThb)}` : undefined} />
        </dl>
        {s.plan === "free" && breakEven > 0 && (
          <p className="mt-4 border-t border-line-2 pt-4 text-ink-2">
            ถ้านับเฉพาะค่าบริการ {pro.name} คุ้มเมื่อจ้างเกินเดือนละ <span className="tnum font-semibold text-ink">{baht(breakEven)}</span> ต่ำกว่านั้นใช้แบบฟรีประหยัดกว่า
          </p>
        )}
      </Card>

      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 @3xl:grid-cols-3">
        {ORDER.map((id) => {
          const p = s.plans[id];
          const mine = id === s.plan;
          const lower = ORDER.indexOf(id) < ORDER.indexOf(s.plan);
          return (
            <Card as="li" key={id} className={cn("flex flex-col", mine && "!border-ink")}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">{p.name}</h2>
                {mine && <Tag tone="ink">ใช้อยู่ตอนนี้</Tag>}
              </div>
              <p className="mt-2">
                <span className="tnum text-4xl font-semibold">{baht(p.priceThb)}</span>
                {p.priceThb > 0 && <span className="text-sm text-ink-2"> ต่อ 30 วัน</span>}
              </p>
              <ul className="mt-4 grid flex-1 content-start gap-2 border-t border-line-2 pt-4">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Dash />
                    <span className="min-w-0">{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 empty:hidden">
                {id === "free" ? (
                  mine ? null : (
                    <p className="flex min-h-12 items-center text-sm text-ink-2">กลับมาใช้เองเมื่อแพ็กเกจหมดอายุ</p>
                  )
                ) : lower || forever ? (
                  mine ? null : (
                    <p className="flex min-h-12 items-center text-sm text-ink-2">{lower ? "รวมอยู่ในแพ็กเกจของคุณแล้ว" : "ติดต่อทีม Edity เพื่อเปลี่ยนแพ็กเกจ"}</p>
                  )
                ) : (
                  <Button
                    variant={mine ? "line" : id === "pro" || s.plan === "pro" ? "ink" : "line"}
                    className="w-full"
                    disabled={closed}
                    onClick={() =>
                      openCheckout({
                        kind: PLAN_KIND[id],
                        onSuccess: () => {
                          setDone(`${p.name}ใช้งานได้แล้ว`);
                          reload();
                        },
                      })
                    }
                  >
                    {mine ? "ต่ออีก 30 วัน" : `เลือก ${p.name}`}
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </ul>
      <p className="max-w-[78ch] px-1 text-sm text-ink-2 sm:px-2">
        {closed ? "ตอนนี้ยังไม่เปิดรับชำระเงิน แพ็กเกจฟรีใช้ได้ตามปกติ" : `จ่ายครั้งเดียวต่อ 30 วัน ไม่ตัดเงินเองเดือนถัดไป${s.plan === "pro" && s.until ? ` ถ้าเปลี่ยนเป็น ${s.plans.agency.name} วันที่เหลือของ${pro.name}จะแปลงเป็นวันเพิ่มให้ตามมูลค่า` : ""}`}
      </p>
    </div>
  );
}

function Figure({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div>
      <dt className="text-sm text-ink-2">{k}</dt>
      <dd className="tnum mt-0.5 text-2xl font-semibold">{v}</dd>
      {sub && <dd className="mt-0.5 text-sm text-ink-2">{sub}</dd>}
    </div>
  );
}

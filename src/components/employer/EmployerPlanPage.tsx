"use client";

/** /employer/plan: what the employer pays today, and what each plan changes. Every figure comes from the API. */
import { useState } from "react";
import { useApi } from "@/lib/api/hooks";
import type { EmployerPlanId, PaymentCatalog } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Dash } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { PLAN_KIND, useEmployerPlan, type EmployerPlanState } from "./plan-state";

const ORDER: EmployerPlanId[] = ["free", "pro", "agency"];

export function EmployerPlanPage() {
  const { data, error, reload } = useEmployerPlan();
  return (
    <Page>
      <PageHead title="แพ็กเกจ" sub="ใช้ฟรีได้ตลอด แพ็กเกจแบบจ่ายเงินลดค่าบริการต่องานและเพิ่มจำนวนครีเอเตอร์ต่อแคมเปญ" />
      <div className="mt-8">
        {data ? (
          <Body s={data} reload={reload} />
        ) : error ? (
          <Empty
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
    <>
      {done && (
        <p role="status" className="mb-5 rounded-[12px] bg-n-50 px-4 py-3 text-[14.5px] font-medium">
          {done}
        </p>
      )}
      <dl className="grid gap-x-8 gap-y-4 border-y border-line-2 py-5 sm:grid-cols-3">
        <Figure k="แพ็กเกจตอนนี้" v={cur.name} sub={s.until ? `ใช้ได้ถึง ${thDate(s.until)}` : forever ? "ไม่มีวันหมดอายุ" : undefined} />
        <Figure k="AI Match เดือนนี้" v={cur.aiMatchesPerMonth < 0 ? `${s.matchesThisMonth} ครั้ง` : `${s.matchesThisMonth} จาก ${cur.aiMatchesPerMonth} ครั้ง`} sub={cur.aiMatchesPerMonth < 0 ? "ไม่จำกัดจำนวนครั้ง" : undefined} />
        <Figure k="ค่าจ้างที่จ่ายใน 30 วัน" v={baht(s.monthlySpendThb)} sub={s.plan === "free" && s.proSavingsThb > 0 ? `${pro.name} จะลดค่าบริการได้ ${baht(s.proSavingsThb)}` : undefined} />
      </dl>
      {s.plan === "free" && breakEven > 0 && (
        <p className="mt-4 max-w-[66ch] text-[15px] text-ink-2">
          ถ้านับเฉพาะค่าบริการ {pro.name} คุ้มเมื่อจ้างเกินเดือนละ <span className="tnum font-semibold text-ink">{baht(breakEven)}</span> ต่ำกว่านั้นใช้แบบฟรีประหยัดกว่า
        </p>
      )}

      <ul className="mt-8 grid gap-4 lg:grid-cols-3">
        {ORDER.map((id) => {
          const p = s.plans[id];
          const mine = id === s.plan;
          const lower = ORDER.indexOf(id) < ORDER.indexOf(s.plan);
          return (
            <li key={id} className={cn("flex flex-col rounded-[16px] border bg-white p-5", mine ? "border-ink" : "border-line")}>
              <h2 className="text-[1.15rem] font-bold">{p.name}</h2>
              <p className="mt-2">
                <span className="tnum text-[1.65rem] font-bold leading-none">{baht(p.priceThb)}</span>
                {p.priceThb > 0 && <span className="text-[14px] text-ink-2"> ต่อ 30 วัน</span>}
              </p>
              <ul className="mt-4 grid flex-1 content-start gap-2 text-[15px]">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Dash />
                    <span className="min-w-0">{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5">
                {id === "free" ? (
                  <p className="flex min-h-11 items-center text-[14px] text-ink-2">{mine ? "ใช้อยู่ตอนนี้" : "กลับมาใช้เองเมื่อแพ็กเกจหมดอายุ"}</p>
                ) : lower || forever ? (
                  <p className="flex min-h-11 items-center text-[14px] text-ink-2">{mine ? "ใช้อยู่ตอนนี้" : lower ? "รวมอยู่ในแพ็กเกจของคุณแล้ว" : "ติดต่อทีม Edity เพื่อเปลี่ยนแพ็กเกจ"}</p>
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
            </li>
          );
        })}
      </ul>
      <p className="mt-4 max-w-[70ch] text-[14px] text-ink-2">
        {closed ? "ตอนนี้ยังไม่เปิดรับชำระเงิน แพ็กเกจฟรีใช้ได้ตามปกติ" : `จ่ายครั้งเดียวต่อ 30 วัน ไม่ตัดเงินเองเดือนถัดไป${s.plan === "pro" && s.until ? ` ถ้าเปลี่ยนเป็น ${s.plans.agency.name} วันที่เหลือของ${pro.name}จะแปลงเป็นวันเพิ่มให้ตามมูลค่า` : ""}`}
      </p>
    </>
  );
}

function Figure({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div>
      <dt className="text-[14px] text-ink-2">{k}</dt>
      <dd className="tnum mt-0.5 text-[1.2rem] font-bold leading-tight">{v}</dd>
      {sub && <dd className="mt-0.5 text-[13.5px] text-ink-2">{sub}</dd>}
    </div>
  );
}

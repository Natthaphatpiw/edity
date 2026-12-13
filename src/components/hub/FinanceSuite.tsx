"use client";

/**
 * A creator's year in money. Totals, jobs and late payments are for everyone; papers, the 50 ทวิ
 * folder, the per-month tables and the spreadsheet are part of Pro (the API holds the same line).
 * One year at a time: figures of another year never stay on screen while a new one loads.
 */
import { useRef, useState } from "react";
import { Download, FileText } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { CreatorTaxInfo, FinanceSummary, PlannerItem } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Empty, Group, inputClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { DocumentModal } from "./finance/DocumentModal";
import { JobMoneyModal } from "./finance/JobMoneyModal";
import { LatePayments } from "./finance/LatePayments";
import { be, dayOf, payoutYear, saveText, thaiDay, whtOf, yearCsv } from "./finance/money";
import { TaxInfoForm } from "./finance/TaxInfoForm";
import { Payouts, YearTables } from "./finance/YearTables";

export function FinanceSuite() {
  const [thisYear] = useState(() => Number(thaiDay(Date.now()).slice(0, 4)));
  const [year, setYear] = useState(thisYear);
  const { data, error, reload } = useApi<FinanceSummary>(`/v1/hub/finance/summary?year=${year}`);
  const [tax, setTax] = useState<CreatorTaxInfo | null>(null);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [open, setOpen] = useState<{ what: "papers" | "money"; item: PlannerItem } | null>(null);
  const issuer = useRef<HTMLDivElement>(null);

  const f = data?.year === year ? data : null;
  const info = tax ?? data?.taxInfo ?? null;
  const years = [...new Set([year, thisYear, ...(data?.years ?? [])])].sort((a, b) => b - a);

  const pro = (heading = "ออกเอกสารและสรุปปีภาษีด้วย Edity Pro") =>
    openCheckout({ kind: "pro_plan", heading, sub: "ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ คลังใบ 50 ทวิ และไฟล์สรุปปีภาษี", onSuccess: reload });
  const papers = (item: PlannerItem) => (f?.isPro ? setOpen({ what: "papers", item }) : pro());
  const money = (item: PlannerItem) => setOpen({ what: "money", item });
  const fillTax = () => {
    setOpen(null);
    setTimeout(() => {
      issuer.current?.scrollIntoView({ block: "start" });
      issuer.current?.querySelector("input")?.focus({ preventScroll: true });
    }, 0);
  };

  const fromEdity = f ? f.payouts.filter((p) => payoutYear(p) === f.year).reduce((s, p) => s + p.netThb - p.whtThb, 0) : 0;
  const missingDocs = f ? f.items.filter((it) => it.pay === "paid" && (it.whtPct ?? 0) > 0 && !it.taxDocUrl).length : 0;

  return (
    <Page>
      <PageHead
        title="การเงินและภาษี"
        sub="รายได้จากงานที่จดไว้ในแพลนเนอร์ ออกเอกสารให้ลูกค้า และเก็บใบหักภาษีไว้ใช้ตอนยื่น"
        action={
          <>
            <span className="w-[124px]">
              <select aria-label="ปีภาษี" value={year} onChange={(e) => setYear(Number(e.target.value))} className={cn(inputClass, "tnum")}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    ปี {be(y)}
                  </option>
                ))}
              </select>
            </span>
            <Button variant="line" disabled={!f || (f.isPro && f.paidCount === 0 && !fromEdity)} onClick={() => f && (f.isPro ? saveText(yearCsv(f), `edity-รายได้-${be(year)}.csv`) : pro("ไฟล์สรุปปีภาษีด้วย Edity Pro"))}>
              <Download size={16} /> ไฟล์ Excel
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mt-6">
          <Problem>{error}</Problem>
          <Button size="sm" variant="line" className="mt-3" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : !f ? (
        <div className="mt-7 grid gap-6" role="status" aria-label={`กำลังโหลดปี ${be(year)}`}>
          <div className="h-[92px] animate-pulse rounded-[16px] bg-n-50" />
          <div className="h-[260px] animate-pulse rounded-[16px] bg-n-50" />
        </div>
      ) : (
        <>
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5 sm:grid-cols-4">
            {(
              [
                ["รายได้ก่อนหักภาษี", f.grossThb, f.paidCount ? `ได้รับแล้ว ${f.paidCount} งาน` : "ยังไม่มีงานที่ได้รับเงิน"],
                ["ถูกหัก ณ ที่จ่าย", f.whtThb, missingDocs ? `ยังขาดใบ 50 ทวิ ${missingDocs} งาน` : f.whtThb ? "มีใบ 50 ทวิ ครบ" : "ไม่มีรายการที่ถูกหัก"],
                ["รับสุทธิ", f.netThb, `ปี ${be(f.year)}`],
                ["รอโอน", f.pendingThb, f.pendingCount ? `${f.pendingCount} งาน` : "ไม่มีค้าง"],
              ] as const
            ).map(([label, n, note]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[14px] text-ink-2">{label}</dt>
                <dd className="tnum mt-0.5 text-[1.45rem] font-bold leading-tight sm:text-[1.6rem]">{baht(n)}</dd>
                <dd className="tnum mt-1 text-[13px] text-ink-2">{note}</dd>
              </div>
            ))}
          </dl>
          {fromEdity > 0 && <p className="tnum mt-3 text-[14px] text-ink-2">ยังไม่รวมเงินจาก Edity {baht(fromEdity)} ที่โอนในปีนี้ ดูรายการด้านล่าง ไฟล์ Excel รวมให้แล้ว</p>}

          {info && <LatePayments items={[...f.overdue30, ...f.overdue15]} tax={info} onOpen={money} />}

          <section aria-labelledby="jobs-h" className="mt-10">
            <h2 id="jobs-h" className="text-[1.15rem] font-bold">
              งานปี {be(f.year)}
            </h2>
            {f.items.length === 0 ? (
              <div className="mt-3">
                <Empty title={`ยังไม่มีงานที่มีค่าจ้างในปี ${be(f.year)}`} action={<ButtonLink href="/hub/planner">เปิดแพลนเนอร์</ButtonLink>}>
                  เพิ่มงานหรือรายรับในแพลนเนอร์แล้วใส่ยอดเงิน งานนั้นจะขึ้นที่นี่พร้อมออกเอกสารได้
                </Empty>
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-line-2 border-y border-line-2">
                {f.items.map((it) => {
                  const wht = whtOf(it.amount, it.whtPct);
                  return (
                    <li key={it.id} className="grid gap-x-5 gap-y-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                      <div className="min-w-0">
                        <p className="truncate text-[15.5px] font-medium">{it.title}</p>
                        <p className="tnum text-[13.5px] text-ink-2">
                          {it.brand && `${it.brand} · `}
                          {it.pay === "paid" ? `ได้รับเงิน ${thDate(dayOf(it))}` : it.pay === "waiting" ? "รอโอน" : "ยังไม่ตกลงกัน ไม่นับในยอดรวม"}
                          {(it.whtPct ?? 0) > 0 && (
                            <>
                              {" · "}หัก {it.whtPct}%{" "}
                              {it.taxDocUrl ? (
                                <a href={it.taxDocUrl} target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-4">
                                  เปิดใบ 50 ทวิ
                                </a>
                              ) : (
                                "ยังไม่มีใบ 50 ทวิ"
                              )}
                            </>
                          )}
                        </p>
                      </div>
                      <p className="tnum text-[15.5px] font-semibold sm:text-right">
                        {baht(it.amount - wht)}
                        {wht > 0 && <span className="block text-[13px] font-normal text-ink-2">จาก {baht(it.amount)}</span>}
                      </p>
                      <div className="flex gap-2">
                        <Button size="sm" variant="line" onClick={() => papers(it)}>
                          <FileText size={15} /> ออกเอกสาร
                        </Button>
                        <Button size="sm" variant="quiet" onClick={() => money(it)}>
                          เงินและภาษี
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <YearTables f={f} onPro={() => pro()} />
          {info && <Payouts f={f} hasAccount={!!info.promptPayId || !!info.bankAccount} />}
          <p className="mt-8 max-w-[70ch] text-[13.5px] text-ink-2">ตัวเลขทั้งหมดมาจากรายการที่คุณบันทึก นับตามวันที่ได้รับเงิน ใช้ประกอบการยื่นภาษีได้ แต่ควรตรวจกับนักบัญชีหรือกรมสรรพากรก่อนยื่นจริง</p>
        </>
      )}

      {info && (
        <div ref={issuer} id="issuer" className="mt-10 scroll-mt-28 border-t border-line pt-8">
          <Group title="ข้อมูลผู้ออกเอกสารและรับเงิน" sub="ขึ้นบนเอกสารทุกใบ และเป็นบัญชีที่ Edity ใช้โอนเงินให้คุณ ไม่แสดงในโปรไฟล์">
            <TaxInfoForm first={info} onSaved={setTax} />
          </Group>
        </div>
      )}

      {open?.what === "papers" && info && <DocumentModal key={`${open.item.id}:${open.item.pay}`} item={open.item} tax={info} onSaved={reload} onClose={() => setOpen(null)} onPaid={() => setOpen({ what: "money", item: open.item })} onFillTax={fillTax} />}
      {open?.what === "money" && f && <JobMoneyModal item={open.item} isPro={f.isPro} onSaved={reload} onClose={() => setOpen(null)} />}
    </Page>
  );
}

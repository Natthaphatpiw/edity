"use client";

/**
 * A creator's year in money. Totals, jobs and late payments are for everyone; papers, the 50 ทวิ
 * folder, the per-month tables and the spreadsheet are part of Pro (the API holds the same line).
 * One year at a time: figures of another year never stay on screen while a new one loads.
 */
import { useRef, useState } from "react";
import { useApi } from "@/lib/api/hooks";
import { everyRow } from "@/lib/api/pages";
import type { CreatorTaxInfo, FinanceSummary, Payout, PlannerItem } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, thDate } from "@/lib/util/format";
import { Dropdown } from "@/components/workspace/form";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { Empty, Group } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { DocumentModal } from "./finance/DocumentModal";
import { JobMoneyModal } from "./finance/JobMoneyModal";
import { LatePayments } from "./finance/LatePayments";
import { be, dayOf, saveText, thaiDay, whtOf, yearCsv } from "./finance/money";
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
  const [file, setFile] = useState<{ busy: boolean; err: string | null }>({ busy: false, err: null });
  // the file holds every transfer of the year, also those the page has not loaded yet
  const save = async (f: FinanceSummary) => {
    if (file.busy) return;
    setFile({ busy: true, err: null });
    try {
      const payouts = await everyRow<Payout>(`/v1/hub/finance/payouts?year=${f.year}`, { items: f.payouts, page: f.payoutsPage });
      saveText(yearCsv({ ...f, payouts }), `edity-รายได้-${be(f.year)}.csv`);
      setFile({ busy: false, err: null });
    } catch (e) {
      setFile({ busy: false, err: (e as Error).message });
    }
  };
  const papers = (item: PlannerItem) => (f?.isPro ? setOpen({ what: "papers", item }) : pro());
  const money = (item: PlannerItem) => setOpen({ what: "money", item });
  const fillTax = () => {
    setOpen(null);
    setTimeout(() => {
      issuer.current?.scrollIntoView({ block: "start" });
      issuer.current?.querySelector("input")?.focus({ preventScroll: true });
    }, 0);
  };

  const fromEdity = f?.fromEdityThb ?? 0;
  const missingDocs = f ? f.items.filter((it) => it.pay === "paid" && (it.whtPct ?? 0) > 0 && !it.taxDocUrl).length : 0;

  return (
    <Page>
      <PageHead
        title="การเงินและภาษี"
        sub="รายได้จากงานที่จดไว้ในแพลนเนอร์ ออกเอกสารให้ลูกค้า และเก็บใบหักภาษีไว้ใช้ตอนยื่น"
        action={
          <>
            <span className="w-[136px]">
              <Dropdown label="ปีภาษี" value={String(year)} onChange={(v) => setYear(Number(v))} options={years.map((y) => [String(y), `ปี ${be(y)}`] as const)} className="tnum !rounded-full !pl-5 !shadow-raise focus-visible:!shadow-[inset_0_0_0_2px_var(--ink)]" />
            </span>
            <Button variant="line" disabled={!f || file.busy || (f.isPro && f.paidCount === 0 && !fromEdity)} onClick={() => f && (f.isPro ? void save(f) : pro("ไฟล์สรุปปีภาษีด้วย Edity Pro"))}>
              <Duo name="download" size={18} /> {file.busy ? "กำลังเตรียมไฟล์" : "ไฟล์ Excel"}
            </Button>
          </>
        }
      />

      {file.err && <Problem className="mt-5">ทำไฟล์ไม่สำเร็จ กดไฟล์ Excel อีกครั้ง {file.err}</Problem>}
      {error ? (
        <div className="mt-5">
          <Problem>{error}</Problem>
          <Button size="sm" variant="line" className="mt-3" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : !f ? (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 @5xl:grid-cols-[356px_minmax(0,1fr)]" role="status" aria-label={`กำลังโหลดปี ${be(year)}`}>
          <div className="h-72 animate-pulse rounded-3xl bg-ink/5" />
          <div className="h-96 animate-pulse rounded-3xl bg-ink/5" />
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @5xl:grid-cols-[356px_minmax(0,1fr)]">
            <div className="min-w-0 @5xl:sticky @5xl:top-28 low:static">
              {/* the year in one look: what reached the account, then how it got there and what is still out */}
              <Card tone="sky" as="div">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 @2xl:grid-cols-2 @5xl:grid-cols-[minmax(0,1fr)]">
                  <dl>
                    <dt className="font-medium">
                      รับสุทธิ <span className="tnum font-normal text-n-700">ปี {be(f.year)}</span>
                    </dt>
                    <dd className="tnum mt-1.5 text-4xl font-semibold">{baht(f.netThb)}</dd>
                  </dl>
                  <dl className="mt-4 divide-y divide-[#c6dcf1] border-t border-[#c6dcf1] @2xl:mt-0 @2xl:border-t-0 @5xl:mt-4 @5xl:border-t">
                    {(
                      [
                        ["รอโอน", f.pendingThb, f.pendingCount ? `${f.pendingCount} งาน` : "ไม่มีค้าง"],
                        ["รายได้ก่อนหักภาษี", f.grossThb, f.paidCount ? `ได้รับแล้ว ${f.paidCount} งาน` : "ยังไม่มีงานที่ได้รับเงิน"],
                        ["ถูกหัก ณ ที่จ่าย", f.whtThb, missingDocs ? `ยังขาดใบ 50 ทวิ ${missingDocs} งาน` : f.whtThb ? "มีใบ 50 ทวิ ครบ" : "ไม่มีรายการที่ถูกหัก"],
                      ] as const
                    ).map(([label, n, note]) => (
                      <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5 last:pb-0">
                        <dt className="text-[0.9375rem]">{label}</dt>
                        <dd className="tnum text-right text-lg font-semibold">{baht(n)}</dd>
                        <dd className="tnum text-sm text-n-700">{note}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {fromEdity > 0 && <p className="tnum mt-3 border-t border-[#c6dcf1] pt-3 text-sm text-n-700">ยังไม่รวมเงินจาก Edity {baht(fromEdity)} ที่โอนในปีนี้ ดูรายการด้านล่าง ไฟล์ Excel รวมให้แล้ว</p>}
              </Card>
            </div>

            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
              {info && <LatePayments items={[...f.overdue30, ...f.overdue15]} tax={info} onOpen={money} />}

              <Card aria-labelledby="jobs-h">
                <CardHead id="jobs-h" title={`งานปี ${be(f.year)}`} />
                {f.items.length === 0 ? (
                  <Empty plain icon="coin" title={`ยังไม่มีงานที่มีค่าจ้างในปี ${be(f.year)}`} action={<ButtonLink href="/hub/planner">เปิดแพลนเนอร์</ButtonLink>}>
                    เพิ่มงานหรือรายรับในแพลนเนอร์แล้วใส่ยอดเงิน งานนั้นจะขึ้นที่นี่พร้อมออกเอกสารได้
                  </Empty>
                ) : (
                  <ul className="mt-1.5 divide-y divide-line-2">
                    {f.items.map((it) => {
                      const wht = whtOf(it.amount, it.whtPct);
                      return (
                        <li key={it.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2.5 py-3.5 last:pb-0 sm:grid-cols-[minmax(0,1fr)_6.5rem_auto]">
                          <div className="min-w-0">
                            <p className="line-clamp-2 font-medium">{it.title}</p>
                            <Facts className="tnum text-sm text-ink-2">
                              {it.brand || null}
                              {it.pay === "paid" ? `ได้รับเงิน ${thDate(dayOf(it))}` : it.pay === "waiting" ? <span className="text-ink">รอโอน</span> : "ยังไม่ตกลงกัน ไม่นับในยอดรวม"}
                              {(it.whtPct ?? 0) > 0 && `หัก ${it.whtPct}%`}
                              {(it.whtPct ?? 0) > 0 &&
                                (it.taxDocUrl ? (
                                  <a href={it.taxDocUrl} target="_blank" rel="noreferrer" className="font-medium text-sky-deep hover:text-ink hover:underline">
                                    เปิดใบ 50 ทวิ
                                  </a>
                                ) : (
                                  "ยังไม่มีใบ 50 ทวิ"
                                ))}
                            </Facts>
                          </div>
                          <p className="tnum self-start text-right text-lg font-semibold sm:self-center">
                            {baht(it.amount - wht)}
                            {wht > 0 && <span className="block text-sm font-normal text-ink-2">จาก {baht(it.amount)}</span>}
                          </p>
                          <div className="col-span-2 flex gap-2 sm:col-span-1">
                            <Button size="sm" variant="line" onClick={() => papers(it)}>
                              <Duo name="receipt" size={18} /> ออกเอกสาร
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
              </Card>

              {info && <Payouts f={f} hasAccount={!!info.promptPayId || !!info.bankAccount} />}
            </div>
          </div>

          <YearTables f={f} onPro={() => pro()} />
          <p className="mt-4 max-w-[70ch] px-1 text-sm text-ink-2">ตัวเลขทั้งหมดมาจากรายการที่คุณบันทึก นับตามวันที่ได้รับเงิน ใช้ประกอบการยื่นภาษีได้ แต่ควรตรวจกับนักบัญชีหรือกรมสรรพากรก่อนยื่นจริง</p>
        </>
      )}

      {info && (
        <div ref={issuer} id="issuer" className="mt-6 scroll-mt-28">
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

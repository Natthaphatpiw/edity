"use client";

import { useRest } from "@/lib/api/pages";
import type { FinanceSummary, Payout } from "@/lib/api/types";
import { baht, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead, Tag } from "@/components/ui/Card";
import { LoadMore } from "@/components/ui/LoadMore";
import { be, monthName } from "./money";

const th = "pb-2 pl-4 text-right font-normal text-ink-2 first:pl-0 first:text-left";
const td = "tnum py-2.5 pl-4 text-right first:pl-0 first:text-left";
const payDays = (n?: number) => (n === undefined ? "–" : n === 0 ? "วันเดียวกัน" : `${n} วัน`);

/** month by month and client by client: part of Pro; the free plan sees what it would hold, not numbers */
export function YearTables({ f, onPro }: { f: FinanceSummary; onPro: () => void }) {
  if (!f.isPro)
    return (
      <Card className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 md:mt-5">
        <div className="min-w-0 flex-1 basis-[300px]">
          <h2 className="text-xl font-semibold">สรุปทั้งปีและเอกสารอยู่ในแพ็กเกจ Pro</h2>
          <p className="mt-1 max-w-[66ch] text-sm text-ink-2">รายได้รายเดือน ลูกค้ารายไหนจ่ายเร็ว ออกใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ เก็บใบ 50 ทวิ และไฟล์ Excel ไว้ใช้ตอนยื่นภาษี</p>
        </div>
        <Button variant="line" onClick={onPro}>
          ดูแพ็กเกจ Pro
        </Button>
      </Card>
    );
  if (!f.byMonth.length && !f.byBrand.length) return null;
  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-5 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      {f.byMonth.length > 0 && (
        <Card aria-labelledby="months-h">
          <CardHead id="months-h" title="เงินที่ได้รับรายเดือน" />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-[0.9375rem]">
              <thead>
                <tr className="border-b border-line-2 text-sm">
                  <th scope="col" className={th}>เดือน</th>
                  <th scope="col" className={th}>ก่อนหัก</th>
                  <th scope="col" className={th}>ถูกหัก</th>
                  <th scope="col" className={th}>รับสุทธิ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {f.byMonth.map((m) => (
                  <tr key={m.month}>
                    <td className={td}>{monthName(m.month)}</td>
                    <td className={td}>{baht(m.gross)}</td>
                    <td className={td}>{m.wht ? baht(m.wht) : "–"}</td>
                    <td className={`${td} font-semibold`}>{baht(m.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {f.byBrand.length > 0 && (
        <Card aria-labelledby="brands-h">
          <CardHead id="brands-h" title="แยกตามลูกค้า" />
          <div className="mt-3 hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-[0.9375rem]">
              <thead>
                <tr className="border-b border-line-2 text-sm">
                  <th scope="col" className={th}>ลูกค้า</th>
                  <th scope="col" className={th}>งาน</th>
                  <th scope="col" className={th}>จ่ายแล้ว</th>
                  <th scope="col" className={th}>ค้างอยู่</th>
                  <th scope="col" className={th}>จ่ายภายใน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {f.byBrand.map((b) => (
                  <tr key={b.brand}>
                    <td className={`${td} max-w-[180px] truncate`}>{b.brand || "ไม่ระบุชื่อ"}</td>
                    <td className={td}>{b.deals}</td>
                    <td className={td}>{baht(b.paid)}</td>
                    <td className={td}>{b.waiting ? baht(b.waiting) : "–"}</td>
                    <td className={td}>{payDays(b.avgPayDays)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* phones: a client a row, with the same five figures */}
          <ul className="mt-1.5 divide-y divide-line-2 sm:hidden">
            {f.byBrand.map((b) => (
              <li key={b.brand} className="tnum py-3">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{b.brand || "ไม่ระบุชื่อ"}</span>
                  <span className="shrink-0 text-sm text-ink-2">{b.deals} งาน</span>
                </p>
                <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 text-sm [&_dd]:inline [&_dt]:inline [&_dt]:text-ink-2">
                  <div>
                    <dt>จ่ายแล้ว </dt>
                    <dd className="font-medium">{baht(b.paid)}</dd>
                  </div>
                  <div>
                    <dt>ค้างอยู่ </dt>
                    <dd className="font-medium">{b.waiting ? baht(b.waiting) : "–"}</dd>
                  </div>
                  <div>
                    <dt>จ่ายภายใน </dt>
                    <dd className="font-medium">{payDays(b.avgPayDays)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-2">จ่ายภายใน นับเฉลี่ยจากวันที่ลงคลิปถึงวันที่ได้รับเงิน</p>
        </Card>
      )}
    </div>
  );
}

const STATUS: Record<Payout["status"], string> = { pending: "รอ Edity โอน", paid: "โอนแล้ว", void: "ยกเลิก" };

/** what Edity itself owes or paid: work hired on Edity, style packs, template royalties */
export function Payouts({ f, hasAccount }: { f: FinanceSummary; hasAccount: boolean }) {
  const { items: rows, more } = useRest<Payout>(`/v1/hub/finance/payouts?year=${f.year}`, { items: f.payouts, page: f.payoutsPage }, 50);
  if (!rows.length) return null;
  return (
    <Card aria-labelledby="edity-h">
      <CardHead
        id="edity-h"
        title={
          <>
            เงินจาก Edity <span className="tnum font-normal text-ink-2">{more.total.toLocaleString("th-TH")}</span>
          </>
        }
      />
      <p className="mt-0.5 max-w-[66ch] text-sm text-ink-2">งานที่จ้างผ่าน Edity และยอดขายของคุณบน Edity โอนในปี {be(f.year)} รวมรายการที่ยังรอโอน ไม่รวมในยอดด้านบน</p>
      {!hasAccount && rows.some((p) => p.status === "pending") && (
        <p className="mt-3 rounded-2xl bg-warn-tint px-4 py-3 text-sm">
          ใส่พร้อมเพย์หรือเลขบัญชีก่อน Edity จึงโอนให้ได้{" "}
          <a href="#issuer" className="-my-2 inline-flex min-h-9 items-center font-medium underline underline-offset-4 pointer-coarse:min-h-11">
            ไปใส่เลย
          </a>
        </p>
      )}
      <ul className="mt-1.5 divide-y divide-line-2">
        {rows.map((p) => (
          <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 py-3.5 last:pb-0">
            <span className="min-w-0">
              <span className="line-clamp-2 font-medium">{p.label}</span>
              <span className="tnum mt-0.5 block text-sm text-ink-2">
                ยอดเต็ม {baht(p.grossThb)} ค่าบริการ {baht(p.feeThb)}
                {p.whtThb > 0 && ` ภาษีหัก ณ ที่จ่าย ${baht(p.whtThb)}`}
              </span>
            </span>
            <span className="flex flex-col items-end gap-1">
              <span className="tnum text-lg font-semibold">{baht(p.netThb - p.whtThb)}</span>
              <Tag tone={p.status === "paid" ? "good" : "plain"}>
                {STATUS[p.status]}
                {p.paidAt && ` ${thDate(p.paidAt)}`}
              </Tag>
            </span>
          </li>
        ))}
      </ul>
      <LoadMore more={more} />
    </Card>
  );
}

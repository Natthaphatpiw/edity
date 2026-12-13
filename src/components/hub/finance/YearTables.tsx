"use client";

import type { FinanceSummary, Payout } from "@/lib/api/types";
import { baht, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { be, monthName, payoutYear } from "./money";

const th = "py-2.5 pl-4 text-right font-medium text-ink-2 first:pl-0 first:text-left";
const td = "tnum py-2.5 pl-4 text-right first:pl-0 first:text-left";

/** month by month and client by client: part of Pro; the free plan sees what it would hold, not numbers */
export function YearTables({ f, onPro }: { f: FinanceSummary; onPro: () => void }) {
  if (!f.isPro)
    return (
      <section className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[16px] border border-line px-5 py-5">
        <div className="min-w-0 flex-1 basis-[300px]">
          <h2 className="text-[1.05rem] font-bold">สรุปทั้งปีและเอกสารอยู่ในแพ็กเกจ Pro</h2>
          <p className="mt-1 max-w-[60ch] text-[14.5px] text-ink-2">รายได้รายเดือน ลูกค้ารายไหนจ่ายเร็ว ออกใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ เก็บใบ 50 ทวิ และไฟล์ Excel ไว้ใช้ตอนยื่นภาษี</p>
        </div>
        <Button onClick={onPro}>ดูแพ็กเกจ Pro</Button>
      </section>
    );
  if (!f.byMonth.length && !f.byBrand.length) return null;
  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-2">
      {f.byMonth.length > 0 && (
        <section aria-labelledby="months-h" className="min-w-0">
          <h2 id="months-h" className="text-[1.15rem] font-bold">
            เงินที่ได้รับรายเดือน
          </h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-[14.5px]">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className={th}>เดือน</th>
                  <th scope="col" className={th}>ก่อนหัก</th>
                  <th scope="col" className={th}>ถูกหัก</th>
                  <th scope="col" className={th}>รับสุทธิ</th>
                </tr>
              </thead>
              <tbody>
                {f.byMonth.map((m) => (
                  <tr key={m.month} className="border-b border-line-2">
                    <td className={td}>{monthName(m.month)}</td>
                    <td className={td}>{baht(m.gross)}</td>
                    <td className={td}>{m.wht ? baht(m.wht) : "–"}</td>
                    <td className={`${td} font-semibold`}>{baht(m.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {f.byBrand.length > 0 && (
        <section aria-labelledby="brands-h" className="min-w-0">
          <h2 id="brands-h" className="text-[1.15rem] font-bold">
            แยกตามลูกค้า
          </h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-[14.5px]">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className={th}>ลูกค้า</th>
                  <th scope="col" className={th}>งาน</th>
                  <th scope="col" className={th}>จ่ายแล้ว</th>
                  <th scope="col" className={th}>ค้างอยู่</th>
                  <th scope="col" className={th}>จ่ายภายใน</th>
                </tr>
              </thead>
              <tbody>
                {f.byBrand.map((b) => (
                  <tr key={b.brand} className="border-b border-line-2">
                    <td className={`${td} max-w-[160px] truncate`}>{b.brand || "ไม่ระบุชื่อ"}</td>
                    <td className={td}>{b.deals}</td>
                    <td className={td}>{baht(b.paid)}</td>
                    <td className={td}>{b.waiting ? baht(b.waiting) : "–"}</td>
                    <td className={td}>{b.avgPayDays === undefined ? "–" : b.avgPayDays === 0 ? "วันเดียวกัน" : `${b.avgPayDays} วัน`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[13px] text-ink-2">จ่ายภายใน นับเฉลี่ยจากวันที่ลงคลิปถึงวันที่ได้รับเงิน</p>
        </section>
      )}
    </div>
  );
}

const STATUS: Record<Payout["status"], string> = { pending: "รอ Edity โอน", paid: "โอนแล้ว", void: "ยกเลิก" };

/** what Edity itself owes or paid: work hired on Edity, style packs, template royalties */
export function Payouts({ f, hasAccount }: { f: FinanceSummary; hasAccount: boolean }) {
  const rows = f.payouts.filter((p) => p.status === "pending" || payoutYear(p) === f.year);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="edity-h" className="mt-10">
      <h2 id="edity-h" className="text-[1.15rem] font-bold">
        เงินจาก Edity
      </h2>
      <p className="mt-1 max-w-[66ch] text-[14px] text-ink-2">งานที่จ้างผ่าน Edity และยอดขายของคุณบน Edity โอนในปี {be(f.year)} รวมรายการที่ยังรอโอน ไม่รวมในยอดด้านบน</p>
      {!hasAccount && rows.some((p) => p.status === "pending") && (
        <p className="mt-3 rounded-[12px] bg-warn-tint px-4 py-3 text-[14.5px]">
          ใส่พร้อมเพย์หรือเลขบัญชีก่อน Edity จึงโอนให้ได้{" "}
          <a href="#issuer" className="font-semibold underline underline-offset-4">
            ไปใส่เลย
          </a>
        </p>
      )}
      <ul className="mt-3 divide-y divide-line-2 border-y border-line-2">
        {rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-baseline gap-x-5 gap-y-1 py-3 text-[14.5px]">
            <span className="min-w-0 flex-1 basis-[220px]">
              <span className="block truncate font-medium">{p.label}</span>
              <span className="tnum block text-[13.5px] text-ink-2">
                ยอดเต็ม {baht(p.grossThb)} ค่าบริการ {baht(p.feeThb)}
                {p.whtThb > 0 && ` ภาษีหัก ณ ที่จ่าย ${baht(p.whtThb)}`}
              </span>
            </span>
            <span className="text-[13.5px] text-ink-2">
              {STATUS[p.status]}
              {p.paidAt && ` ${thDate(p.paidAt)}`}
            </span>
            <span className="tnum w-[92px] text-right font-semibold">{baht(p.netThb - p.whtThb)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

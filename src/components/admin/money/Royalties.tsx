"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { FEES, type AdminRoyalties } from "@/lib/api/types";
import { Button } from "@/components/ui/Button";
import { Facts } from "@/components/ui/Facts";
import { Field, inputClass, NumberInput } from "@/components/workspace/form";
import { baht, ErrorLine, num, Panel, Skeleton } from "../ui";
import { ConfirmMoney } from "./ConfirmMoney";

/** Bangkok's month, `back` months ago, as YYYY-MM */
function monthOf(now: number, back: number) {
  const d = new Date(now + 7 * 3_600_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 7);
}
const monthName = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("th-TH", { month: "long", year: "numeric" });

/** a finished month's share for authors of paid templates, handed out once */
export function Royalties({ onShared }: { onShared: (text: string) => void }) {
  const [now] = useState(() => Date.now());
  const lastDone = monthOf(now, 1);
  const [month, setMonth] = useState(lastDone);
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const { data, error, reload, setData } = useApi<AdminRoyalties>(`/v1/admin/money/royalties?month=${month}`);
  const r = data?.month === month ? data : null;
  const pool = Number(typed ?? r?.suggestedThb ?? 0) || 0;
  const running = month > lastDone;

  return (
    <Panel
      title="ส่วนแบ่งเทมเพลตรายเดือน"
      sub={`แบ่งรายได้ Pro ส่วนหนึ่งให้เจ้าของเทมเพลตที่สมาชิก Pro ใช้ สมาชิกทุกคนมีน้ำหนักเท่ากัน ค่าเริ่มต้น ${FEES.royaltyPct}%`}
      action={
        <label className="text-sm">
          <span className="sr-only">เดือน</span>
          <select
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setTyped(null);
            }}
            className={`${inputClass} w-auto`}
          >
            {Array.from({ length: 12 }, (_, i) => monthOf(now, i)).map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {error ? (
        <ErrorLine error={error} onRetry={reload} />
      ) : !r ? (
        <Skeleton className="h-28" />
      ) : (
        <>
          <Facts className="text-base">
            <>
              รายได้ Pro เดือน{monthName(r.month)} <b className="tnum">{baht(r.proThb)}</b>
            </>
            <>
              ใช้เทมเพลต <b className="tnum">{num(r.exports)}</b> ครั้ง
            </>
            <>
              เจ้าของ <b className="tnum">{num(r.authors.length)}</b> คน
            </>
          </Facts>
          {r.authors.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="text-left text-xs text-ink-2">
                  <tr>
                    <th className="pb-2 font-medium">เจ้าของเทมเพลต</th>
                    <th className="pb-2 text-right font-medium">ใช้ไป</th>
                    <th className="pb-2 text-right font-medium">สัดส่วน</th>
                    <th className="pb-2 text-right font-medium">ได้รับ</th>
                  </tr>
                </thead>
                <tbody>
                  {r.authors.map((a) => (
                    <tr key={a.userId} className="border-t border-line-2">
                      <td className="py-2 pr-2">{a.name}</td>
                      <td className="tnum py-2 text-right">{num(a.exports)}</td>
                      <td className="tnum py-2 text-right">{Math.round(a.share * 1000) / 10}%</td>
                      {/* the server rounds each share down to a whole baht */}
                      <td className="tnum py-2 text-right font-semibold">{baht(a.thb ?? Math.floor(pool * a.share + 1e-6))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.sharedThb !== undefined ? (
            <p className="mt-3 text-sm text-ink-2">
              แบ่งไปแล้ว <span className="tnum font-semibold text-ink">{baht(r.sharedThb)}</span> ยอดของแต่ละคนอยู่ในรายการรอโอน
            </p>
          ) : running ? (
            <p className="mt-3 text-sm text-ink-2">เดือนนี้ยังไม่จบ แบ่งได้ตั้งแต่วันแรกของเดือนหน้า</p>
          ) : r.exports === 0 ? (
            <p className="mt-3 text-sm text-ink-2">เดือนนี้ไม่มีใครใช้เทมเพลตที่ต้องแบ่ง</p>
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <Field label="ยอดที่จะแบ่ง" className="w-48">
                <NumberInput value={typed ?? String(r.suggestedThb)} onChange={setTyped} suffix="บาท" />
              </Field>
              <Button onClick={() => setOpen(true)} disabled={pool < 1}>
                แบ่งให้ {num(r.authors.length)} คน
              </Button>
            </div>
          )}
          {open && (
            <ConfirmMoney
              title={`แบ่งส่วนแบ่งเดือน${monthName(r.month)}`}
              sub="แบ่งได้เดือนละครั้งเดียว ระบบสร้างยอดรอโอนให้ทีละคน ยังไม่มีเงินออกจากบัญชี"
              amountLabel="ยอดรวมที่จะแบ่ง"
              amount={baht(pool)}
              who={r.authors.length > 3 ? `${r.authors.slice(0, 3).map((a) => a.name).join(", ")} และอีก ${r.authors.length - 3} คน` : r.authors.map((a) => a.name).join(", ")}
              rows={[["คิดเป็น", r.proThb > 0 ? `${((pool / r.proThb) * 100).toFixed(1)}% ของรายได้ Pro เดือนนั้น` : "เดือนนั้นไม่มีรายได้ Pro"]]}
              send={async () => setData(await api<AdminRoyalties>("/v1/admin/money/royalties", { body: { month: r.month, poolThb: pool } }))}
              action={`แบ่ง ${baht(pool)}`}
              onDone={() => {
                setOpen(false);
                onShared(`แบ่งส่วนแบ่งเดือน${monthName(r.month)} ${baht(pool)} แล้ว`);
              }}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )}
    </Panel>
  );
}

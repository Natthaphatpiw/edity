"use client";

import { useApi } from "@/lib/api/hooks";
import { FEES, type PaymentCatalog } from "@/lib/api/types";
import { fileSize } from "@/lib/market/labels";
import { baht } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";

/** what a creator pays, for someone who has not signed in; prices and limits come from the server */
export function CreatorPrices() {
  const { data, error, reload } = useApi<PaymentCatalog>("/v1/payments/catalog");
  if (!data)
    return error ? (
      <div className="flex flex-wrap items-center gap-3 text-base text-ink-2">
        <p>โหลดราคาไม่ได้ในตอนนี้</p>
        <Button variant="line" size="sm" className="h-10" onClick={reload}>
          ลองอีกครั้ง
        </Button>
      </div>
    ) : (
      <div className="h-56 animate-pulse rounded-2xl bg-n-100" aria-busy />
    );
  const pro = data.proPlan;
  const small = [...data.creditPacks].sort((a, b) => a.priceThb - b.priceThb)[0];
  const rows = [
    { name: "ฟรี", price: baht(0), what: `คลังวิดีโอ ลิงก์ตรวจงาน มีเดียคิท และแพลนเนอร์ มีคนจ้างผ่าน Edity ค่าบริการ ${FEES.creatorPct}% ของค่าจ้าง`, href: "/hub", go: "เปิด Creator Hub" },
    {
      name: "Pro",
      price: `${baht(pro.priceThb)} ต่อ 30 วัน`,
      what: `${pro.monthlyCredits} เครดิต AI ทุกเดือน คลัง ${fileSize(pro.storageBytes)} เอกสารการเงินและภาษี ค่าบริการเหลือ ${pro.creatorFeePct ?? FEES.creatorProPct}%`,
      href: "/hub/plan",
      go: "เทียบแพ็กเกจ",
    },
    ...(small ? [{ name: "เติมเครดิต AI", price: `เริ่ม ${baht(small.priceThb)}`, what: `${small.credits} เครดิต จ่ายผ่าน PromptPay ใช้เฉพาะตอนให้ AI ทำงาน`, href: "/studio", go: "ลองตัดคลิป" }] : []),
  ];
  return (
    <ul className="divide-y divide-line-2 border-y border-line-2">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-1 gap-x-6 gap-y-1 py-4 items-baseline md:grid-cols-[9rem_11rem_minmax(0,1fr)_auto]">
          <h3 className="text-base font-semibold">{r.name}</h3>
          <p className="tnum text-base font-semibold">{r.price}</p>
          <p className="text-base text-ink-2">{r.what}</p>
          <ButtonLink href={r.href} variant="quiet" size="sm" className="h-10 justify-self-start max-md:-ml-3.5">
            {r.go}
          </ButtonLink>
        </li>
      ))}
    </ul>
  );
}

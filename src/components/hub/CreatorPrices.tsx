"use client";

import { useApi } from "@/lib/api/hooks";
import { FEES, type PaymentCatalog } from "@/lib/api/types";
import { fileSize } from "@/lib/market/labels";
import { baht } from "@/lib/util/format";
import { PriceRows } from "@/components/employer/BrandPrices";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dash } from "@/components/ui/Marks";
import { Empty } from "@/components/workspace/form";
import { Skeleton } from "@/components/ui/Skeleton";

/** what a creator pays, for someone who has not signed in; prices and limits come from the server */
export function CreatorPrices() {
  const { data, error, reload } = useApi<PaymentCatalog>("/v1/payments/catalog");
  if (!data)
    return error ? (
      <Empty
        icon="receipt"
        title="โหลดราคาไม่ได้ในตอนนี้"
        action={
          <Button variant="line" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        }
      />
    ) : (
      <Skeleton className="h-72 rounded-3xl" aria-busy />
    );
  const pro = data.proPlan;
  const small = [...data.creditPacks].sort((a, b) => a.priceThb - b.priceThb)[0];
  const rows = [
    { id: "free", name: "ฟรี", price: baht(0), what: `คลังวิดีโอ ลิงก์ตรวจงาน มีเดียคิท และแพลนเนอร์ มีคนจ้างผ่าน Edity ค่าบริการ ${FEES.creatorPct}% ของค่าจ้าง`, href: "/hub", go: "เปิด Creator Hub" },
    ...(small ? [{ id: "credits", name: "เติมเครดิต AI", price: `เริ่ม ${baht(small.priceThb)}`, what: `${small.credits} เครดิต จ่ายผ่าน PromptPay ใช้เฉพาะตอนให้ AI ทำงาน`, href: "/studio", go: "ลองตัดคลิป" }] : []),
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_356px]">
      <Card as="div" className="!py-1.5 sm:!py-2">
        <PriceRows rows={rows} />
      </Card>
      <Card tone="sky" as="div">
        <h3 className="font-medium">Pro</h3>
        <p className="tnum mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-3xl font-semibold">{baht(pro.priceThb)}</span>
          <span className="text-n-700">ต่อ 30 วัน</span>
        </p>
        <ul className="mt-3 grid gap-1.5 text-n-700">
          {[`${pro.monthlyCredits} เครดิต AI ทุกเดือน`, `คลัง ${fileSize(pro.storageBytes)}`, "เอกสารการเงินและภาษี", `ค่าบริการเหลือ ${pro.creatorFeePct ?? FEES.creatorProPct}%`].map((x) => (
            <li key={x} className="flex gap-2.5">
              <Dash /> {x}
            </li>
          ))}
        </ul>
        <ButtonLink href="/hub/plan" variant="line" size="lg" className="mt-6 w-full">
          เทียบแพ็กเกจ
        </ButtonLink>
      </Card>
    </div>
  );
}

"use client";

import { useApi } from "@/lib/api/hooks";
import type { PaymentCatalog } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Empty } from "@/components/workspace/form";
import { Skeleton } from "@/components/ui/Skeleton";

/** today's prices for someone who has not signed in; they come from the server, never from this file */
export function BrandPrices() {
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
      <Skeleton className="h-96 rounded-3xl" aria-busy />
    );
  const free = data.employerPlans.find((p) => p.id === "free");
  const rows = [
    ...data.ugcPacks.map((p) => ({ id: p.id, name: p.name, price: baht(p.priceThb), per: "", what: `${p.includes.join(", ")} รวมค่าบริการแล้ว`, href: "/employer/packs", go: "ดูแพ็ก" })),
    ...data.employerPlans.filter((p) => p.id !== "free").map((p) => ({ id: p.id, name: p.name, price: baht(p.priceThb), per: "ต่อ 30 วัน", what: p.features.join(", "), href: "/employer/plan", go: "ดูแพ็กเกจ" })),
  ];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_356px]">
      {/* where most brands start: nothing to buy first, so it leads */}
      {free && (
        <Card tone="sky" as="div" className="flex flex-col lg:order-last">
          <h3 className="font-medium">จ้างทีละงาน</h3>
          <p className="tnum mt-1 text-3xl font-semibold">ค่าบริการ {free.buyerFeePct}%</p>
          <p className="mt-1 text-n-700">บวกจากค่าจ้างที่ตกลงกัน ไม่มีค่ารายเดือน</p>
          <div className="mt-auto pt-6">
            <ButtonLink href="/employer" variant="line" size="lg" className="w-full">
              เริ่มหาครีเอเตอร์
            </ButtonLink>
          </div>
        </Card>
      )}
      <Card as="div" className="!py-1.5 sm:!py-2">
        <PriceRows rows={rows} />
      </Card>
    </div>
  );
}

/** what one can buy, one per line: what it is, what is in it, its price and where to see more */
export function PriceRows({ rows }: { rows: { id: string; name: string; price: string; per?: string; what: string; href: string; go: string }[] }) {
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 divide-y divide-line-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      {rows.map((r) => (
        <li key={r.id} className="col-span-full grid grid-cols-subgrid items-center gap-y-2 py-4">
          <div className="min-w-0 max-sm:col-span-2">
            <h3 className="font-medium">{r.name}</h3>
            <p className="mt-0.5 text-sm text-ink-2">{r.what}</p>
          </div>
          <p className="tnum sm:text-right">
            <span className="text-lg font-semibold">{r.price}</span>
            {r.per && <span className="ml-1.5 text-sm text-ink-2 sm:ml-0 sm:block">{r.per}</span>}
          </p>
          <ButtonLink href={r.href} variant="line" size="sm" className="justify-self-end sm:w-full">
            {r.go}
          </ButtonLink>
        </li>
      ))}
    </ul>
  );
}

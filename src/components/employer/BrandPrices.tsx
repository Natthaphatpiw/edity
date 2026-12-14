"use client";

import { useApi } from "@/lib/api/hooks";
import type { PaymentCatalog } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";

/** today's prices for someone who has not signed in; they come from the server, never from this file */
export function BrandPrices() {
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
  const free = data.employerPlans.find((p) => p.id === "free");
  const rows = [
    ...(free ? [{ id: "free", name: "จ้างทีละงาน", price: `ค่าบริการ ${free.buyerFeePct}%`, what: "บวกจากค่าจ้างที่ตกลงกัน ไม่มีค่ารายเดือน", href: "/employer", go: "เริ่มหาครีเอเตอร์" }] : []),
    ...data.ugcPacks.map((p) => ({ id: p.id, name: p.name, price: baht(p.priceThb), what: `${p.includes.join(", ")} รวมค่าบริการแล้ว`, href: "/employer/packs", go: "ดูแพ็ก" })),
    ...data.employerPlans.filter((p) => p.id !== "free").map((p) => ({ id: p.id, name: p.name, price: `${baht(p.priceThb)} ต่อ 30 วัน`, what: p.features.join(", "), href: "/employer/plan", go: "ดูแพ็กเกจ" })),
  ];
  return (
    <ul className="divide-y divide-line-2 border-y border-line-2">
      {rows.map((r) => (
        <li key={r.id} className="grid grid-cols-1 gap-x-6 gap-y-1 py-4 items-baseline md:grid-cols-[11rem_11rem_minmax(0,1fr)_auto]">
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

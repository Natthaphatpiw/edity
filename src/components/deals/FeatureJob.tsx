"use client";

/** Paying to have a job post shown first. The price and the number of days come from the API. */
import { Megaphone } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { JobPost, PaymentCatalog } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";

type Addon = PaymentCatalog["addons"][number];

/** what featuring costs; null while loading or when payments are closed */
export function useFeatureAddon(on: boolean): Addon | null {
  const { data } = useApi<PaymentCatalog>(on ? "/v1/payments/catalog" : null);
  if (!data || data.mode === "closed") return null;
  return data.addons.find((a) => a.kind === "job_featured") ?? null;
}

export function FeatureJob({ job, addon, onDone }: { job: Pick<JobPost, "id" | "title" | "status" | "featured" | "featuredUntil">; addon: Addon | null; onDone: () => void }) {
  const openCheckout = useCheckout((s) => s.openCheckout);
  if (job.status !== "open" || (!addon && !job.featured)) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2">
      {job.featured && job.featuredUntil && <span>ประกาศนี้อยู่บนสุดถึง {thDate(job.featuredUntil)} พร้อมป้ายโปรโมต</span>}
      {addon && (
        <>
          <Button
            variant="line"
            size="sm"
            className="h-10"
            onClick={() =>
              openCheckout({
                kind: "job_featured",
                itemId: job.id,
                heading: "ดันประกาศขึ้นบนสุด",
                sub: `${job.title} แสดงก่อนประกาศอื่น ${addon.days} วัน พร้อมป้ายโปรโมต`,
                onSuccess: onDone,
              })
            }
          >
            <Megaphone size={15} aria-hidden /> {job.featured ? `ต่ออีก ${addon.days} วัน` : "ดันขึ้นบนสุด"} {baht(addon.priceThb)}
          </Button>
          {!job.featured && <span>แสดงก่อนประกาศอื่น {addon.days} วัน</span>}
        </>
      )}
    </div>
  );
}

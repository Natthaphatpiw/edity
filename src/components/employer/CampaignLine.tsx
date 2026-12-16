import Link from "next/link";
import { CAMPAIGN_GOALS, type Campaign } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Facts } from "@/components/ui/Facts";

/** one campaign in a list: what it is, and how many of the people wanted are hired. The whole line opens it */
export function CampaignLine({ c }: { c: Campaign }) {
  const hired = c.hiredCount ?? 0;
  const pct = Math.min(100, (hired / Math.max(1, c.creatorsWanted)) * 100);
  return (
    <Link
      href={`/employer/campaigns?id=${c.id}`}
      className="-mx-2 grid grid-cols-[minmax(0,1fr)] items-center gap-x-6 gap-y-2.5 rounded-2xl px-2 py-3 transition-colors hover:bg-n-100 @lg:grid-cols-[minmax(0,1fr)_12rem] @4xl:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <span className="min-w-0">
        <span className="block font-medium">{c.title}</span>
        <Facts as="span" className="tnum mt-0.5 text-sm text-ink-2">
          {CAMPAIGN_GOALS[c.goal]}
          {c.budgetPerCreator > 0 ? `${baht(c.budgetPerCreator)} ต่อคน` : "แลกสินค้า"}
        </Facts>
      </span>
      <span>
        <span className="flex items-baseline justify-between gap-3 text-sm text-ink-2">
          <span>
            จ้างแล้ว{" "}
            <b className="tnum font-semibold text-ink">
              {hired}/{c.creatorsWanted}
            </b>
          </span>
          <span>
            ในรายชื่อ <span className="tnum">{c.memberCount ?? 0}</span>
          </span>
        </span>
        <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-n-200">
          <span className="block h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
        </span>
      </span>
    </Link>
  );
}

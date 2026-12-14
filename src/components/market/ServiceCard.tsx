import Link from "next/link";
import { BadgeCheck, Star } from "lucide-react";
import type { ServiceCard as SC } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { SampleTag } from "@/components/ui/Marks";

export const followers = (s: { platforms: { followers: number }[] }) => s.platforms.reduce((m, p) => Math.max(m, p.followers), 0);

/**
 * One service in a directory: who, what, how big the channel is and from how much. Rows compare
 * better than tiles here, because most creators have no cover picture yet and the price is what
 * a buyer scans for. A real cover shows as a thumbnail; without one the creator's face leads.
 */
export function ServiceRow({ s, demo: asDemo }: { s: SC; demo?: boolean }) {
  // seed creators carry sample numbers; a real creator's row shows only what is true so far
  const demo = asDemo ?? s.creator.demo;
  const reach = followers(s.creator);
  return (
    <li className="group relative -mx-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 rounded-xl px-3 py-4 transition-colors hover:bg-desk-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-5">
      {!demo && s.cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- a cover the creator uploaded, served from the API
        <img src={s.cover} alt="" loading="lazy" className="aspect-[4/3] w-24 rounded-lg object-cover sm:w-32" />
      ) : (
        <Initial name={s.creator.name} image={s.creator.avatar} size={52} />
      )}
      <div className="min-w-0">
        <p className="text-base font-semibold leading-snug">
          <Link href={`/hire/services/${s.id}`} className="after:absolute after:inset-0 after:rounded-xl">
            {s.title}
          </Link>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-2">
          <span className="truncate text-ink">{s.creator.name}</span>
          {s.creator.verified && <BadgeCheck size={15} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
          {demo ? <SampleTag className="ml-1 shrink-0" /> : s.boosted && <span className="ml-1 shrink-0 rounded border border-n-300 px-1.5 text-xs text-ink-2">โปรโมต</span>}
        </p>
        <p className="tnum mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            {s.platforms.slice(0, 4).map((p) => (
              <PlatformIcon key={p} p={p} size={15} />
            ))}
            {reach > 0 && <span>{count(reach)} ผู้ติดตาม</span>}
          </span>
          {s.reviewCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Star size={14} className="fill-current text-star" aria-hidden />
              <b className="font-semibold text-ink">{s.rating.toFixed(1)}</b> ({s.reviewCount})
            </span>
          ) : (
            <span>ยังไม่มีรีวิว</span>
          )}
          {s.creator.responseHours > 0 && <span>ตอบใน {s.creator.responseHours} ชม.</span>}
        </p>
      </div>
      <p className="tnum col-start-2 mt-2 text-lg font-semibold sm:col-start-3 sm:mt-0 sm:text-right">
        <span className="text-xs font-normal text-ink-2 sm:block">เริ่มต้น </span>
        {baht(s.startingPrice)}
      </p>
    </li>
  );
}

export function ServiceRows({ items, demo, className }: { items: SC[]; demo?: boolean; className?: string }) {
  return (
    <ul className={cn("divide-y divide-line-2 border-y border-line-2", className)}>
      {items.map((s) => (
        <ServiceRow key={s.id} s={s} demo={demo} />
      ))}
    </ul>
  );
}

/** the same footprint as the rows while they load */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-line-2 border-y border-line-2" aria-busy="true" aria-label="กำลังโหลดรายการ">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex animate-pulse gap-4 py-4">
          <span className="h-13 w-13 shrink-0 rounded-full bg-n-100" />
          <span className="flex-1 space-y-2.5 pt-1">
            <span className="block h-4 w-3/5 rounded bg-n-100" />
            <span className="block h-3 w-2/5 rounded bg-n-100" />
            <span className="block h-3 w-1/3 rounded bg-n-100" />
          </span>
        </li>
      ))}
    </ul>
  );
}

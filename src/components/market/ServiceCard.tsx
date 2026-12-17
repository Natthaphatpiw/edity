import Link from "next/link";
import { Star } from "lucide-react";
import type { ServiceCard as SC } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Card, Tag } from "@/components/ui/Card";
import { SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Face, listCard, listRow, Verified } from "./Cover";

export const followers = (s: { platforms: { followers: number }[] }) => s.platforms.reduce((m, p) => Math.max(m, p.followers), 0);

/** a real cover shows as a thumbnail; without one the creator's face leads */
function Lead({ s, demo, size }: { s: SC; demo: boolean; size: number }) {
  if (demo || !s.cover) return <Face name={s.creator.name} image={s.creator.avatar} size={size} />;
  // eslint-disable-next-line @next/next/no-img-element -- a cover the creator uploaded, served from the API
  return <img src={s.cover} alt="" loading="lazy" className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />;
}

function Score({ s }: { s: SC }) {
  if (s.reviewCount <= 0) return <>ยังไม่มีรีวิว</>;
  return (
    <span className="inline-flex items-center gap-1">
      <Star size={14} className="fill-current text-star" aria-hidden />
      <b className="font-semibold text-ink">{s.rating.toFixed(1)}</b> ({s.reviewCount})
    </span>
  );
}

/**
 * One service as a tile of the directory: who makes it, what it is, then the three figures a buyer
 * compares. The price is the largest of them. Two ways on: the person, or the packages.
 */
export function ServiceTile({ s }: { s: SC }) {
  // seed creators carry sample numbers; a real creator's tile shows only what is true so far
  const demo = s.creator.demo;
  const reach = followers(s.creator);
  return (
    <Card as="li" className="flex flex-col">
      <div className="flex items-center gap-3">
        <Lead s={s} demo={demo} size={56} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-base font-medium">
            <span className="truncate">{s.creator.name}</span>
            {s.creator.verified && <Verified />}
          </p>
          <p className="mt-0.5 flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
            <span className="inline-flex items-center gap-1">
              {s.platforms.slice(0, 4).map((p) => (
                <PlatformIcon key={p} p={p} size={16} />
              ))}
            </span>
            {demo ? <SampleTag /> : s.boosted && <Tag>โปรโมต</Tag>}
          </p>
        </div>
      </div>

      <h2 className="mt-1 text-base">
        <Link href={`/hire/services/${s.id}`} className="block pt-2.5 hover:underline">
          <span className="line-clamp-2 min-h-[3.1em]">
          {s.title}
          </span>
        </Link>
      </h2>

      <dl className="tnum mt-3 grid grid-cols-[1fr_auto_1fr] items-end gap-x-3">
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-ink-2">ผู้ติดตาม</dt>
          <dd className="text-lg font-semibold">{reach > 0 ? count(reach) : "ไม่ระบุ"}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-ink-2">{s.reviewCount > 0 ? `${s.reviewCount} รีวิว` : "ยังไม่มีรีวิว"}</dt>
          <dd className="flex items-center gap-1 text-lg font-semibold">
            {s.reviewCount > 0 ? (
              <>
                <Star size={15} className="fill-current text-star" aria-hidden />
                {s.rating.toFixed(1)}
              </>
            ) : (
              "ใหม่"
            )}
          </dd>
        </div>
        <div className="flex flex-col-reverse text-right">
          <dt className="text-xs text-ink-2">เริ่มต้น</dt>
          <dd className="text-lg font-semibold">{baht(s.startingPrice)}</dd>
        </div>
      </dl>
      {s.creator.responseHours > 0 && <p className="mt-2 text-sm text-ink-2">ตอบใน {s.creator.responseHours} ชม.</p>}

      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
        <ButtonLink href={`/hire/creators/${s.creator.handle}`} variant="line" className="!px-2">
          โปรไฟล์
        </ButtonLink>
        <ButtonLink href={`/hire/services/${s.id}`} variant="line" className="!px-2 !font-semibold">
          ดูแพ็กเกจ
        </ButtonLink>
      </div>
    </Card>
  );
}

/** One service as a line of a short list: the same facts, for a page that is already about someone */
export function ServiceRow({ s, demo: asDemo }: { s: SC; demo?: boolean }) {
  const demo = asDemo ?? s.creator.demo;
  const reach = followers(s.creator);
  return (
    <li className={cn(listRow, "grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]")}>
      <Lead s={s} demo={demo} size={52} />
      <div className="min-w-0">
        <p className="font-medium">
          <Link href={`/hire/services/${s.id}`} className="after:absolute after:inset-0 after:rounded-2xl">
            {s.title}
          </Link>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-2">
          <span className="truncate text-ink">{s.creator.name}</span>
          {s.creator.verified && <Verified />}
          {demo ? <SampleTag className="ml-1" /> : s.boosted && <Tag className="ml-1">โปรโมต</Tag>}
        </p>
        <p className="tnum mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            {s.platforms.slice(0, 4).map((p) => (
              <PlatformIcon key={p} p={p} size={15} />
            ))}
            {reach > 0 && <span>{count(reach)} ผู้ติดตาม</span>}
          </span>
          <Score s={s} />
          {s.creator.responseHours > 0 && <span>ตอบใน {s.creator.responseHours} ชม.</span>}
        </p>
      </div>
      <p className="tnum col-start-2 mt-1.5 text-lg font-semibold sm:col-start-3 sm:mt-0 sm:text-right">
        <span className="text-xs font-normal text-ink-2 sm:block">เริ่มต้น </span>
        {baht(s.startingPrice)}
      </p>
    </li>
  );
}

/** draws its own card on the ground; inside a card it is plain rows */
export function ServiceRows({ items, demo, className }: { items: SC[]; demo?: boolean; className?: string }) {
  return (
    <ul className={cn(listCard, className)}>
      {items.map((s) => (
        <ServiceRow key={s.id} s={s} demo={demo} />
      ))}
    </ul>
  );
}

/** the same footprint as a list of people while it loads, on a card of its own */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul className={listCard} aria-busy="true" aria-label="กำลังโหลดรายการ">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex animate-pulse gap-4 py-4">
          <span className="size-13 shrink-0 rounded-full bg-ink/5" />
          <span className="flex-1 space-y-2.5 pt-1">
            <span className="block h-4 w-3/5 rounded-full bg-ink/5" />
            <span className="block h-3 w-2/5 rounded-full bg-ink/5" />
            <span className="block h-3 w-1/3 rounded-full bg-ink/5" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** and of a wall of tiles */
export function TilesSkeleton({ tiles = 6, className }: { tiles?: number; className?: string }) {
  return (
    <ul className={className} aria-busy="true" aria-label="กำลังโหลดรายการ">
      {Array.from({ length: tiles }, (_, i) => (
        <li key={i} className="card h-[18.5rem]">
          <div className="animate-pulse">
            <div className="flex items-center gap-3">
              <span className="size-14 rounded-full bg-ink/5" />
              <span className="h-4 w-2/5 rounded-full bg-ink/5" />
            </div>
            <span className="mt-5 block h-4 rounded-full bg-ink/5" />
            <span className="mt-2 block h-4 w-3/5 rounded-full bg-ink/5" />
            <span className="mt-8 block h-6 rounded-full bg-ink/5" />
            <span className="mt-8 block h-12 rounded-full bg-ink/5" />
          </div>
        </li>
      ))}
    </ul>
  );
}

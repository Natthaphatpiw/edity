import Link from "next/link";
import { BadgeCheck, Star } from "lucide-react";
import type { ServiceCard as SC } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { SampleTag } from "@/components/ui/Marks";
import { SampleCover } from "./SampleCover";

const LEVEL = { new: "ครีเอเตอร์ใหม่", rising: "กำลังมาแรง", pro: "มือโปร" } as const;

export const followers = (s: { platforms: { followers: number }[] }) => s.platforms.reduce((m, p) => Math.max(m, p.followers), 0);

/** Fastwork-style gig card: cover, seller, title, rating, starting price */
export function ServiceCardView({ s, demo = true }: { s: SC; demo?: boolean }) {
  return (
    <Link href={`/hire/services/${s.id}`} className="group flex flex-col overflow-hidden rounded-[16px] border border-line bg-white transition-shadow hover:shadow-object">
      <div className="relative aspect-[4/3] overflow-hidden bg-n-100">
        {demo ? (
          <SampleCover category={s.category} line={`@${s.creator.handle}`} size={17} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        )}
        <span className="absolute left-2 top-2 flex gap-1">
          {s.platforms.slice(0, 3).map((p) => (
            <span key={p} className="grid h-7 w-7 place-items-center rounded-full bg-white/95 shadow-object">
              <PlatformIcon p={p} size={15} />
            </span>
          ))}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center gap-2">
          <Initial name={s.creator.name} size={26} />
          <span className="min-w-0 truncate text-[13px] font-medium">{s.creator.name}</span>
          {s.creator.verified && <BadgeCheck size={15} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
          {demo && <SampleTag className="ml-auto shrink-0" />}
        </div>
        <p className="mt-2 line-clamp-2 text-[15px] font-medium leading-snug">{s.title}</p>
        <p className="mt-1.5 text-[12px] text-muted">
          {LEVEL[s.creator.level]} · ผู้ติดตาม {count(followers(s.creator))} · ตอบใน ~{s.creator.responseHours} ชม.
        </p>
        <div className="mt-auto flex items-end justify-between pt-3">
          <span className="flex items-center gap-1 text-[13px]">
            <Star size={14} className="fill-current text-star" />
            <b className="font-semibold">{s.rating.toFixed(1)}</b>
            <span className="text-muted">({s.reviewCount})</span>
          </span>
          <span className="text-right">
            <span className="block text-[11px] text-muted">เริ่มต้น</span>
            <span className={cn("tnum text-[17px] font-semibold")}>{baht(s.startingPrice)}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}

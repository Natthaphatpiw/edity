"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Star } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { JobPost, MarketCategory, Paged, ServiceCard, Template } from "@/lib/api/types";
import { MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { baht, count, thDate } from "@/lib/util/format";
import { TemplateTile } from "@/components/templates/TemplateTile";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { SampleTag } from "@/components/ui/Marks";

/** shown when the API can't be reached, so the page never renders empty */
const FALLBACK_TEMPLATES: Template[] = (
  [
    ["capcut", "ซับคำใหญ่ เน้นคำเหลือง", "review", 5, 14.5],
    ["full", "ป้ายยาครบสูตร", "review", 6, 14.4],
    ["tutor", "สอนทีละขั้น", "tutorial", 5, 14],
    ["punch", "กระแทกทุกคำเด็ด", "review", 6, 10.6],
    ["meme", "มีม POV", "meme", 4, 8.6],
    ["podcast", "พอดแคสต์ตัดแน่น", "tutorial", 5, 17.6],
  ] as const
).map(([id, title, category, slotCount, duration]) => ({
  id: `tpl_${id}`,
  title,
  description: "",
  category,
  tags: [],
  aspectRatio: "9:16",
  duration,
  slotCount,
  spec: null as unknown as Template["spec"],
  cover: `/brand/tpl/${id}.jpg`,
  previewVideo: `/brand/tpl/${id}.mp4`,
  author: { id: "usr_edity", name: "ทีม Edity", handle: "edity" },
  price: 0,
  uses: 0,
  saves: 0,
  source: "edity",
  status: "published",
  createdAt: "",
}));

/** the templates people use most, each shown with real footage */
export function TemplatesRack() {
  const { data } = useApi<Paged<Template>>("/v1/templates?sort=popular");
  const items = (data?.items.length ? data.items : FALLBACK_TEMPLATES).slice(0, 6);
  return (
    <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
      {items.map((t, i) => (
        <TemplateTile key={t.id} t={t} priority={i < 3} className="w-[42vw] shrink-0 snap-start sm:w-auto" />
      ))}
    </div>
  );
}

export function HireList() {
  const { data, error } = useApi<Paged<ServiceCard>>("/v1/market/services?sort=recommended");
  if (error) return <p className="rounded-xl border border-dashed border-line p-5 text-sm text-ink-2">ตอนนี้โหลดรายชื่อครีเอเตอร์ไม่ได้ ลองเปิดหน้า <Link href="/hire" className="underline">จ้างครีเอเตอร์</Link> อีกครั้ง</p>;
  if (!data) return <ListSkeleton rows={4} />;
  return (
    <ul className="divide-y divide-line-2 rounded-[18px] border border-line bg-white">
      {data.items.slice(0, 4).map((s) => (
        <li key={s.id}>
          <Link href={`/hire/services/${s.id}`} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-desk-2 sm:px-5">
            <Initial name={s.creator.name} size={40} image={s.creator.avatar} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                <span className="truncate">{s.creator.name}</span>
                {s.creator.verified && <BadgeCheck size={15} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-ink-2">
                {s.creator.platforms.slice(0, 2).map((p) => (
                  <span key={p.platform} className="flex items-center gap-1">
                    <PlatformIcon p={p.platform} size={13} />
                    <span className="tnum">{count(p.followers)}</span>
                  </span>
                ))}
                <span aria-hidden className="max-[420px]:hidden">·</span>
                <span className="flex min-w-0 items-center gap-1.5 max-[420px]:basis-full">
                  <span className="truncate">{MARKET_CATEGORIES[s.category as MarketCategory]}</span>
                  {s.creator.demo && <SampleTag className="shrink-0" />}
                </span>
              </span>
            </span>
            <span className="hidden items-center gap-1 text-[13px] sm:flex">
              <Star size={13} className="fill-current text-star" /> {s.rating.toFixed(1)}
            </span>
            <span className="w-20 text-right">
              <span className="block text-[11px] text-muted">เริ่มต้น</span>
              <span className="tnum text-[15px] font-semibold">{baht(s.startingPrice)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function JobsList() {
  const { data } = useApi<Paged<JobPost>>("/v1/market/jobs");
  if (!data) return <ListSkeleton rows={3} />;
  return (
    <ul className="space-y-3">
      {data.items.slice(0, 3).map((j) => (
        <li key={j.id}>
          <Link href={`/jobs/${j.id}`} className="block rounded-[14px] border border-line bg-white px-4 py-3.5 transition-colors hover:border-n-400">
            <span className="flex items-start justify-between gap-3">
              <span className="text-[15px] font-medium leading-snug">{j.title}</span>
              <span className="tnum shrink-0 text-[15px] font-semibold">
                {j.budgetMin === j.budgetMax ? baht(j.budgetMax) : `${baht(j.budgetMin)}–${count(j.budgetMax)}`}
              </span>
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-2">
              {j.brandName}
              <span aria-hidden>·</span>
              {j.platforms.map((p) => PLATFORMS[p]).join(", ")}
              <span aria-hidden>·</span>
              ส่งงาน {thDate(j.due)}
              <span aria-hidden>·</span>
              {j.proposalCount} ข้อเสนอ
            </span>
          </Link>
        </li>
      ))}
      <li>
        <Link href="/jobs" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sky-deep hover:underline md:min-h-8">
          ดูงานทั้งหมด <ArrowRight size={15} />
        </Link>
      </li>
    </ul>
  );
}

export function ListSkeleton({ rows }: { rows: number }) {
  return (
    <ul className="space-y-2" aria-busy="true" aria-label="กำลังโหลด">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="h-[68px] animate-pulse rounded-[14px] bg-n-100" />
      ))}
    </ul>
  );
}

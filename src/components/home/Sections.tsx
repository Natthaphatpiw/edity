"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import type { JobPost, MarketCategory, Paged, ServiceCard, Template } from "@/lib/api/types";
import { MARKET_CATEGORIES } from "@/lib/api/types";
import { useIntake, type DeskMode } from "@/lib/studio/intake";
import { onePerKind } from "@/lib/templates/mix";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { TemplateTile } from "@/components/templates/TemplateTile";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { chipClass } from "@/components/ui/Pick";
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

/** the most used template of each kind, so the row shows six different clips rather than six cuts of one */
export function TemplatesRack() {
  const { data } = useApi<Paged<Template>>("/v1/templates?sort=popular&limit=60");
  const items = onePerKind(data?.items.length ? data.items : FALLBACK_TEMPLATES, 6);
  return (
    <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
      {items.map((t) => (
        <TemplateTile key={t.id} t={t} className="w-[38vw] shrink-0 snap-start sm:w-auto" />
      ))}
    </div>
  );
}

const TOOLS: { label: string; icon: DuoName; href: string; mode?: DeskMode }[] = [
  { label: "ตามต้นแบบ", icon: "reference", href: "/studio", mode: "reference" },
  { label: "ให้ Edity คิดให้", icon: "bolt", href: "/studio", mode: "brief" },
  { label: "ตัดเอง", icon: "scissors", href: "/editor" },
  { label: "สร้างภาพ", icon: "image", href: "/images" },
  { label: "เทมเพลต", icon: "templates", href: "/templates" },
  { label: "สร้างเทมเพลต", icon: "post", href: "/templates/new" },
  { label: "แพลนเนอร์", icon: "calendar", href: "/hub/planner" },
  { label: "คลังวิดีโอ", icon: "folder", href: "/hub/videos" },
  { label: "มีเดียคิท", icon: "card", href: "/hub/mediakit" },
  { label: "การเงินและภาษี", icon: "receipt", href: "/hub/finance" },
  { label: "หางาน", icon: "megaphone", href: "/jobs" },
  { label: "พื้นที่นายจ้าง", icon: "store", href: "/employer" },
];

/** every place of Edity, one press away */
export function ToolGrid() {
  const prepare = useIntake((s) => s.prepare);
  return (
    <nav aria-label="เครื่องมือ" className="card !px-2 !py-4 sm:!px-4">
      <ul className="grid grid-cols-4 gap-y-1 lg:grid-cols-6">
        {TOOLS.map((t) => (
          <li key={t.label}>
            <Link
              href={t.href}
              onClick={() => t.mode && prepare({ mode: t.mode })}
              className="flex h-full min-h-[5.5rem] flex-col items-center justify-center gap-2 rounded-2xl px-1 py-3 text-center text-sm transition-colors hover:bg-n-100 sm:min-h-24 sm:text-[0.9375rem]"
            >
              <Duo name={t.icon} size={30} />
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const HIRE_KINDS: MarketCategory[] = ["beauty", "fashion", "food", "travel"];

/** creators who take work, shown as the first lines of the hire card */
export function HirePeople() {
  const { data, error } = useApi<Paged<ServiceCard>>("/v1/market/services?sort=recommended&limit=3");
  return (
    <>
      <ul className="mt-4 flex flex-wrap gap-1.5">
        {HIRE_KINDS.map((k) => (
          <li key={k}>
            <Link href={`/hire?cat=${k}`} className={chipClass(false)}>
              {MARKET_CATEGORIES[k].split("/")[0]}
            </Link>
          </li>
        ))}
      </ul>
      {error ? null : !data ? (
        <ListSkeleton rows={3} />
      ) : (
        <ul className="mt-4 divide-y divide-[#c6dcf1]">
          {data.items.slice(0, 3).map((s) => (
            <li key={s.id}>
              <Link href={`/hire/services/${s.id}`} className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-white/70">
                <Initial name={s.creator.name} size={44} image={s.creator.avatar} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[0.9375rem] font-medium">
                    <span className="truncate">{s.creator.name}</span>
                    {s.creator.verified && (
                      <>
                        <Duo name="shield" size={16} />
                        <span className="sr-only">ยืนยันตัวตนแล้ว</span>
                      </>
                    )}
                    {s.creator.demo && <SampleTag className="ml-1" />}
                  </span>
                  <span className="block truncate text-sm text-n-700">
                    {MARKET_CATEGORIES[s.category as MarketCategory]} <span className="tnum">{s.creator.platforms[0] ? `${count(s.creator.platforms[0].followers)} ผู้ติดตาม` : ""}</span>
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-xs text-n-700">เริ่มต้น</span>
                  <span className="tnum font-semibold">{baht(s.startingPrice)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function JobsList() {
  const { data, error } = useApi<Paged<JobPost>>("/v1/market/jobs?limit=6");
  if (error) return <p className="mt-4 text-sm text-ink-2">ตอนนี้โหลดประกาศงานไม่ได้ ลองเปิดหน้านี้ใหม่อีกครั้ง</p>;
  if (!data) return <ListSkeleton rows={4} />;
  if (!data.items.length) return <p className="mt-4 text-sm text-ink-2">ยังไม่มีประกาศที่เปิดรับตอนนี้</p>;
  return (
    <ul className="mt-2">
      {data.items.slice(0, 6).map((j) => (
        <li key={j.id}>
          <Link
            href={`/jobs/${j.id}`}
            className="-mx-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-2xl px-3 py-3.5 transition-colors hover:bg-n-100 sm:grid-cols-[minmax(0,1fr)_7rem_6rem_8.5rem]"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{j.title}</span>
              <span className="block truncate text-sm text-ink-2">{j.brandName}</span>
            </span>
            <span className="truncate text-sm text-ink-2 max-sm:hidden">{MARKET_CATEGORIES[j.category as MarketCategory] ?? ""}</span>
            <span className="text-sm text-ink-2 max-sm:hidden">ส่ง {thDate(j.due)}</span>
            <span className="tnum text-right text-lg font-semibold">{j.budgetMin === j.budgetMax ? baht(j.budgetMax) : `${baht(j.budgetMin)}–${j.budgetMax.toLocaleString("en-US")}`}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ListSkeleton({ rows, className }: { rows: number; className?: string }) {
  return (
    <ul className={cn("mt-4 space-y-2", className)} aria-busy="true" aria-label="กำลังโหลด">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="h-16 animate-pulse rounded-2xl bg-ink/5" />
      ))}
    </ul>
  );
}

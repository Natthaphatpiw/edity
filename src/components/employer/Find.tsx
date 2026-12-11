"use client";

/**
 * /employer/find: two ways to the same list. On top the employer describes the work and Edity
 * proposes up to five creators; below, every published creator with filters to narrow by hand.
 */
import { useEffect, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { ContentStyle, CreatorCard, DealType, MarketCategory, Platform } from "@/lib/api/types";
import { CONTENT_STYLES, DEAL_TYPES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { CreatorCardSkeleton, CreatorCardView } from "@/components/market/CreatorCard";
import { BriefBox, MatchResults } from "./Brief";
import { CATEGORY_OPTIONS, DEAL_OPTIONS, Dropdown, FOLLOWER_STEPS, PLATFORM_OPTIONS } from "./controls";

const STYLE_OPTIONS = Object.entries(CONTENT_STYLES) as [ContentStyle, string][];
const PRICE_STEPS = [
  ["1000", "ไม่เกิน ฿1,000"],
  ["3000", "ไม่เกิน ฿3,000"],
  ["5000", "ไม่เกิน ฿5,000"],
  ["10000", "ไม่เกิน ฿10,000"],
] as const;
const SORTS = [
  ["recommended", "เรียงตามแนะนำ"],
  ["followers", "ผู้ติดตามมากสุด"],
  ["rating", "คะแนนรีวิวสูงสุด"],
  ["price_asc", "ราคาเริ่มต้นต่ำสุด"],
  ["new", "เปิดโปรไฟล์ล่าสุด"],
] as const;
type Sort = (typeof SORTS)[number][0];
type Step<T extends readonly (readonly [string, string])[]> = T[number][0] | "";

const labelOf = (steps: readonly (readonly [string, string])[], v: string) => steps.find(([k]) => k === v)?.[1] ?? v;

export function EmployerFind() {
  return (
    <Page>
      <PageHead title="หาครีเอเตอร์" sub="เล่างานให้ AI ช่วยเลือกคนที่เข้ากับสินค้า หรือกรองดูเองจากรายชื่อด้านล่าง ดูและเก็บรายชื่อไม่มีค่าใช้จ่าย" />

      <section aria-labelledby="ai-h" className="mt-8">
        <h2 id="ai-h" className="text-[1.3rem] font-bold leading-tight">
          ให้ AI ช่วยหา
        </h2>
        <p className="mt-1 max-w-[66ch] text-[14.5px] text-ink-2">ได้รายชื่อไม่เกิน 5 คน เรียงตามความเข้ากับงาน พร้อมเหตุผลและสิ่งที่ควรเช็กก่อนจ้าง</p>
        <div className="mt-4 max-w-[820px]">
          <BriefBox />
        </div>
        <MatchResults />
      </section>

      <section aria-labelledby="browse-h" className="mt-12 border-t border-line-2 pt-10">
        <h2 id="browse-h" className="text-[1.3rem] font-bold leading-tight">
          เลือกดูเอง
        </h2>
        <Browse />
      </section>
    </Page>
  );
}

function Browse() {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [category, setCategory] = useState<MarketCategory | "">("");
  const [platform, setPlatform] = useState<Platform | "">("");
  const [style, setStyle] = useState<ContentStyle | "">("");
  const [deal, setDeal] = useState<DealType | "">("");
  const [minFollowers, setMinFollowers] = useState<Step<typeof FOLLOWER_STEPS>>("");
  const [maxPrice, setMaxPrice] = useState<Step<typeof PRICE_STEPS>>("");
  const [open, setOpen] = useState(false);
  const [sort, setSort] = useState<Sort>("recommended");
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({ sort });
  if (dq) qs.set("q", dq);
  if (category) qs.set("category", category);
  if (platform) qs.set("platform", platform);
  if (style) qs.set("style", style);
  if (deal) qs.set("deal", deal);
  if (minFollowers) qs.set("minFollowers", minFollowers);
  if (maxPrice) qs.set("maxPrice", maxPrice);
  if (open) qs.set("open", "1");
  const { data, error, loading, reload } = useApi<{ items: CreatorCard[]; total: number }>(`/v1/market/creators?${qs}`);

  const clearSearch = () => {
    setQ("");
    setDq("");
  };
  // what is narrowing the list right now, each one removable on its own
  const active: { key: string; label: string; clear: () => void }[] = [];
  if (dq) active.push({ key: "q", label: `คำค้น "${dq}"`, clear: clearSearch });
  if (category) active.push({ key: "category", label: MARKET_CATEGORIES[category], clear: () => setCategory("") });
  if (platform) active.push({ key: "platform", label: PLATFORMS[platform], clear: () => setPlatform("") });
  if (style) active.push({ key: "style", label: CONTENT_STYLES[style], clear: () => setStyle("") });
  if (deal) active.push({ key: "deal", label: DEAL_TYPES[deal], clear: () => setDeal("") });
  if (minFollowers) active.push({ key: "followers", label: `ผู้ติดตาม ${labelOf(FOLLOWER_STEPS, minFollowers)}`, clear: () => setMinFollowers("") });
  if (maxPrice) active.push({ key: "price", label: `ราคาเริ่มต้น${labelOf(PRICE_STEPS, maxPrice)}`, clear: () => setMaxPrice("") });
  if (open) active.push({ key: "open", label: "รับงานอยู่เท่านั้น", clear: () => setOpen(false) });
  const clearAll = () => {
    setQ("");
    setDq("");
    setCategory("");
    setPlatform("");
    setStyle("");
    setDeal("");
    setMinFollowers("");
    setMaxPrice("");
    setOpen(false);
  };
  const inPanel = active.filter((a) => a.key !== "q" && a.key !== "open").length;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-0 flex-1 basis-[240px]">
          <span className="sr-only">ค้นหาครีเอเตอร์</span>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นจากชื่อ คำแนะนำตัว หรือจังหวัด"
            className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-sky-deep"
          />
        </label>
        <button
          type="button"
          aria-expanded={showFilters}
          aria-controls="creator-filters"
          onClick={() => setShowFilters((v) => !v)}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-[14.5px] font-medium transition-colors hover:border-n-400 md:hidden"
        >
          <SlidersHorizontal size={15} aria-hidden /> ตัวกรอง
          {inPanel > 0 && <span className="tnum text-ink-2">({inPanel})</span>}
        </button>
        <div className="min-w-0 flex-1 sm:w-[210px] sm:flex-none">
          <Dropdown value={sort} onChange={setSort} options={SORTS} label="เรียงลำดับ" />
        </div>
      </div>

      <div id="creator-filters" className={cn("mt-2.5 grid-cols-2 gap-2.5 md:grid md:grid-cols-3", showFilters ? "grid" : "hidden")}>
        <Dropdown value={category} onChange={setCategory} options={[["", "ทุกหมวด"], ...CATEGORY_OPTIONS]} label="หมวดสินค้า" />
        <Dropdown value={platform} onChange={setPlatform} options={[["", "ทุกช่องทาง"], ...PLATFORM_OPTIONS]} label="ช่องทาง" />
        <Dropdown value={style} onChange={setStyle} options={[["", "ทุกสไตล์คลิป"], ...STYLE_OPTIONS]} label="สไตล์คลิป" />
        <Dropdown value={deal} onChange={setDeal} options={[["", "ทุกค่าตอบแทน"], ...DEAL_OPTIONS]} label="รูปแบบค่าตอบแทน" />
        <Dropdown value={minFollowers} onChange={setMinFollowers} options={[["", "ผู้ติดตามทุกขนาด"], ...FOLLOWER_STEPS]} label="ผู้ติดตามขั้นต่ำ" />
        <Dropdown value={maxPrice} onChange={setMaxPrice} options={[["", "ทุกราคา"], ...PRICE_STEPS]} label="ราคาเริ่มต้นไม่เกิน" />
      </div>

      {active.length > 0 && (
        <ul aria-label="ตัวกรองที่ใช้อยู่" className="mt-3 flex flex-wrap items-center gap-1.5">
          {active.map((a) => (
            <li key={a.key}>
              <button
                type="button"
                onClick={a.clear}
                aria-label={`เอาตัวกรอง ${a.label} ออก`}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-n-50 pl-3.5 pr-2.5 text-[13.5px] transition-colors hover:border-n-400 md:h-9"
              >
                <span className="max-w-[16rem] truncate">{a.label}</span>
                <X size={14} className="shrink-0 text-ink-2" aria-hidden />
              </button>
            </li>
          ))}
          {active.length > 1 && (
            <li>
              <button type="button" onClick={clearAll} className="inline-flex h-10 items-center px-2 text-[13.5px] font-medium underline decoration-n-300 underline-offset-4 hover:decoration-ink md:h-9">
                ล้างตัวกรอง
              </button>
            </li>
          )}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        <p className="text-[15px] font-semibold" aria-live="polite">
          {data && (
            <>
              พบ <span className="tnum">{data.items.length}</span> คน
            </>
          )}
        </p>
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-[14.5px]">
          <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="h-[18px] w-[18px] accent-ink" />
          รับงานอยู่เท่านั้น
        </label>
      </div>
      {data && data.items.length > 0 && (
        <p className="text-[13.5px] text-ink-2">
          ผู้ติดตามและยอดดูเป็นตัวเลขที่ครีเอเตอร์กรอกเอง{maxPrice ? " ตัวกรองราคาไม่รวมคนที่ยังไม่ระบุราคา" : ""}
        </p>
      )}

      <div className="mt-3">
        {error && !data ? (
          <Empty
            title="โหลดรายชื่อครีเอเตอร์ไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !data ? (
          <CreatorCardSkeleton />
        ) : data.items.length === 0 ? (
          active.length > 0 ? (
            <Empty
              title="ไม่มีครีเอเตอร์ที่ตรงกับตัวกรองนี้"
              action={
                <Button variant="line" onClick={clearAll}>
                  ล้างตัวกรอง
                </Button>
              }
            >
              ลองเอาตัวกรองออกบางข้อ หรือเล่างานให้ AI ช่วยหาจากด้านบน
            </Empty>
          ) : (
            <Empty title="ยังไม่มีครีเอเตอร์ที่เปิดโปรไฟล์" action={<ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>}>
              ครีเอเตอร์กำลังทยอยเปิดโปรไฟล์ ระหว่างนี้ลงประกาศงานไว้ได้ คนที่สนใจจะยื่นข้อเสนอเข้ามาเอง
            </Empty>
          )
        ) : (
          <>
            {error && (
              <p role="alert" className="mb-3 text-[14px] text-bad">
                โหลดรายชื่อล่าสุดไม่ได้ ที่เห็นอยู่เป็นผลก่อนหน้า {error}
              </p>
            )}
            <ul aria-busy={loading} className={cn("grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3", loading && "opacity-60")}>
              {data.items.map((c) => (
                <li key={c.id}>
                  <CreatorCardView c={c} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

"use client";

/**
 * /employer/find: two ways to the same list. On top the employer describes the work and Edity
 * proposes up to five creators; below, every published creator with filters to narrow by hand.
 */
import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { usePages } from "@/lib/api/pages";
import type { ContentStyle, CreatorCard, DealType, MarketCategory, Platform } from "@/lib/api/types";
import { CONTENT_STYLES, DEAL_TYPES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { LoadMore } from "@/components/ui/LoadMore";
import { chipClass } from "@/components/ui/Pick";
import { Dropdown, Empty, Field, inputClass, Switch } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { CreatorRows } from "@/components/market/CreatorCard";
import { RowsSkeleton } from "@/components/market/ServiceCard";
import { BriefBox, MatchResults } from "./Brief";
import { CATEGORY_OPTIONS, DEAL_OPTIONS, FOLLOWER_STEPS, PLATFORM_OPTIONS } from "./controls";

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

      <Card aria-labelledby="ai-h" className="mt-5 md:mt-6">
        <CardHead id="ai-h" title="ให้ AI ช่วยหา" sub="ได้รายชื่อไม่เกิน 5 คน เรียงตามความเข้ากับงาน พร้อมเหตุผลและสิ่งที่ควรเช็กก่อนจ้าง" />
        <div className="mt-4">
          <BriefBox />
        </div>
      </Card>
      <MatchResults />

      <section aria-labelledby="browse-h" className="mt-8 md:mt-10">
        <h2 id="browse-h" className="px-1 text-2xl font-semibold sm:px-2">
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
  const { data, error, loading, reload, more } = usePages<CreatorCard>(`/v1/market/creators?${qs}`);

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
  const inPanel = active.filter((a) => a.key !== "q").length;

  const search = (placeholder: string) => (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">ค้นหาครีเอเตอร์</span>
      <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className={cn(inputClass, "!rounded-full !pl-11")} />
    </label>
  );

  return (
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* narrow: the search stays out, the rest folds */}
      <div className="flex items-center gap-2 lg:hidden">
        {search("ชื่อ แนะนำตัว หรือจังหวัด")}
        <Button variant="line" aria-expanded={showFilters} aria-controls="creator-filters" onClick={() => setShowFilters((v) => !v)} className="!px-4">
          <Duo name="filter" size={18} /> ตัวกรอง
          {inPanel > 0 && <span className="tnum font-normal">({inPanel})</span>}
        </Button>
      </div>

      <Card
        as="aside"
        id="creator-filters"
        aria-label="ตัวกรอง"
        className={cn("lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8.5rem)] lg:overflow-y-auto low:static low:max-h-none", !showFilters && "max-lg:hidden")}
      >
        <div className="mb-4 max-lg:hidden">{search("ชื่อหรือจังหวัด")}</div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-3 gap-y-4 sm:max-lg:grid-cols-2">
          <Field label="หมวดสินค้า">
            <Dropdown value={category} onChange={setCategory} options={[["", "ทุกหมวด"], ...CATEGORY_OPTIONS]} />
          </Field>
          <Field label="ช่องทาง">
            <Dropdown value={platform} onChange={setPlatform} options={[["", "ทุกช่องทาง"], ...PLATFORM_OPTIONS]} />
          </Field>
          <Field label="สไตล์คลิป">
            <Dropdown value={style} onChange={setStyle} options={[["", "ทุกสไตล์คลิป"], ...STYLE_OPTIONS]} />
          </Field>
          <Field label="รูปแบบค่าตอบแทน">
            <Dropdown value={deal} onChange={setDeal} options={[["", "ทุกค่าตอบแทน"], ...DEAL_OPTIONS]} />
          </Field>
          <Field label="ผู้ติดตามขั้นต่ำ">
            <Dropdown value={minFollowers} onChange={setMinFollowers} options={[["", "ผู้ติดตามทุกขนาด"], ...FOLLOWER_STEPS]} />
          </Field>
          <Field label="ราคาเริ่มต้นไม่เกิน">
            <Dropdown value={maxPrice} onChange={setMaxPrice} options={[["", "ทุกราคา"], ...PRICE_STEPS]} />
          </Field>
        </div>
        <div className="mt-3 text-sm">
          <Switch checked={open} onChange={setOpen} label="รับงานอยู่เท่านั้น" />
        </div>
      </Card>

      <div className="@container min-w-0">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 sm:px-2">
          <p className="text-lg font-semibold" aria-live="polite">
            {data && (
              <>
                พบ <span className="tnum">{data.total.toLocaleString("th-TH")}</span> คน
              </>
            )}
          </p>
          <Dropdown value={sort} onChange={setSort} options={SORTS} label="เรียงลำดับ" className="!h-11 !w-auto !rounded-full text-sm" />
        </div>
        {data && data.items.length > 0 && (
          <p className="px-1 text-sm text-ink-2 sm:px-2">
            ผู้ติดตามและยอดดูเป็นตัวเลขที่ครีเอเตอร์กรอกเอง{maxPrice ? " ตัวกรองราคาไม่รวมคนที่ยังไม่ระบุราคา" : ""}
          </p>
        )}
        {active.length > 0 && (
          <ul aria-label="ตัวกรองที่ใช้อยู่" className="mt-2 flex flex-wrap items-center gap-1.5">
            {active.map((a) => (
              <li key={a.key}>
                <button type="button" onClick={a.clear} aria-label={`เอาตัวกรอง ${a.label} ออก`} className={chipClass(false, "!min-h-9 !pl-3.5 !pr-2.5 pointer-coarse:!min-h-11")}>
                  <span className="max-w-[16rem] truncate">{a.label}</span>
                  <X size={14} className="shrink-0 text-ink-2" aria-hidden />
                </button>
              </li>
            ))}
            {active.length > 1 && (
              <li>
                <button type="button" onClick={clearAll} className="inline-flex min-h-9 items-center px-2 text-sm text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
                  ล้างตัวกรอง
                </button>
              </li>
            )}
          </ul>
        )}
        <div className="mt-3">
          {error && !data ? (
            <Empty
              icon="search"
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
            <RowsSkeleton />
          ) : data.items.length === 0 ? (
            active.length > 0 ? (
              <Empty
                icon="search"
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
              <Empty icon="users" title="ยังไม่มีครีเอเตอร์ที่เปิดโปรไฟล์" action={<ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>}>
                ครีเอเตอร์กำลังทยอยเปิดโปรไฟล์ ระหว่างนี้ลงประกาศงานไว้ได้ คนที่สนใจจะยื่นข้อเสนอเข้ามาเอง
              </Empty>
            )
          ) : (
            <>
              {error && (
                <p role="alert" className="mb-3 text-sm text-bad">
                  โหลดรายชื่อล่าสุดไม่ได้ ที่เห็นอยู่เป็นผลก่อนหน้า {error}
                </p>
              )}
              <CreatorRows items={data.items} busy={loading} className={cn("transition-opacity", loading && "opacity-60")} />
              <LoadMore more={more} unit="คน" />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

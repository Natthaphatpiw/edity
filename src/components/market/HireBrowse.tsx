"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { usePages } from "@/lib/api/pages";
import type { MarketCategory, Platform, ServiceCard } from "@/lib/api/types";
import { FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { LoadMore } from "@/components/ui/LoadMore";
import { chipClass } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { Page, PageHead } from "@/components/ui/PageHead";
import { Empty, inputClass, Switch } from "@/components/workspace/form";
import { Modal } from "@/components/workspace/Modal";
import { ServiceTile } from "./ServiceCard";
import { TilesSkeleton } from "@/components/ui/Skeleton";

const SORTS = [
  ["recommended", "แนะนำ"],
  ["rating", "คะแนนสูงสุด"],
  ["orders", "จ้างบ่อยสุด"],
  ["price_asc", "ราคาต่ำไปสูง"],
  ["price_desc", "ราคาสูงไปต่ำ"],
] as const;
const FOLLOWERS = [
  [0, "ทุกขนาด"],
  [10000, "1 หมื่นขึ้นไป"],
  [50000, "5 หมื่นขึ้นไป"],
  [100000, "1 แสนขึ้นไป"],
] as const;
const BUDGET = [
  [0, "ทุกงบ"],
  [1500, "ไม่เกิน ฿1,500"],
  [3000, "ไม่เกิน ฿3,000"],
  [6000, "ไม่เกิน ฿6,000"],
] as const;

const CATEGORIES = Object.entries(MARKET_CATEGORIES) as [MarketCategory, string][];
/** "บิวตี้/สกินแคร์" is "บิวตี้" on a chip, as on the front page */
const short = (name: string) => name.split("/")[0];
const GRID = "mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 @xl:grid-cols-2 md:gap-5 @4xl:grid-cols-3";

/** /hire?cat=beauty (the chips on the front page) opens with that category picked */
export function HireFromUrl() {
  const cat = useSearchParams().get("cat") ?? "";
  return <HireBrowse key={cat} startWith={cat in MARKET_CATEGORIES ? (cat as MarketCategory) : ""} />;
}

export function HireBrowse({ startWith = "" }: { startWith?: MarketCategory | "" }) {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [category, setCategory] = useState<MarketCategory | "">(startWith);
  const [platform, setPlatform] = useState<Platform | "">("");
  const [minFollowers, setMinFollowers] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);
  const [verified, setVerified] = useState(false);
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>("recommended");
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({ sort });
  if (dq) qs.set("q", dq);
  if (category) qs.set("category", category);
  if (platform) qs.set("platform", platform);
  if (minFollowers) qs.set("minFollowers", String(minFollowers));
  if (maxPrice) qs.set("maxPrice", String(maxPrice));
  if (verified) qs.set("verified", "1");
  const { data, error, loading, more } = usePages<ServiceCard>(`/v1/market/services?${qs}`);
  const activeCount = [category, platform, minFollowers, maxPrice, verified].filter(Boolean).length;
  const clear = () => {
    setCategory("");
    setPlatform("");
    setMinFollowers(0);
    setMaxPrice(0);
    setVerified(false);
  };

  const search = (
    <label className="relative block">
      <span className="sr-only">ค้นหา</span>
      <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหา เช่น สกินแคร์, รีวิวอาหาร" className={cn(inputClass, "!rounded-full !pl-11 text-ellipsis")} />
    </label>
  );
  // beside the list the channels are logos only, so every filter fits on one screen
  const filters = (logos: boolean) => (
    <div className="space-y-5">
      <ChipFilter label="หมวด" all="ทุกหมวด" options={CATEGORIES.map(([k, name]) => [k, short(name), name] as const)} value={category} onChange={setCategory} />
      <ChipFilter
        label="ช่องทาง"
        all="ทุกช่องทาง"
        options={(Object.entries(PLATFORMS) as [Platform, string][]).map(([k, name]) => [
          k,
          <>
            <PlatformIcon p={k} size={logos ? 18 : 15} decor={!logos} /> {!logos && name}
          </>,
          name,
        ])}
        value={platform}
        onChange={setPlatform}
        square={logos}
      />
      <Filter label="ผู้ติดตาม">
        <Select value={String(minFollowers)} onChange={(v) => setMinFollowers(Number(v))} options={FOLLOWERS.map(([v, l]) => [String(v), l])} />
      </Filter>
      <Filter label="งบต่อชิ้นงาน">
        <Select value={String(maxPrice)} onChange={(v) => setMaxPrice(Number(v))} options={BUDGET.map(([v, l]) => [String(v), l])} />
      </Filter>
      <div className="text-sm">
        <Switch checked={verified} onChange={setVerified} label="ยืนยันตัวตนแล้วเท่านั้น" />
      </div>
    </div>
  );

  return (
    <Page>
      <PageHead
        title="จ้างครีเอเตอร์"
        sub="เลือกแพ็กเกจที่ราคาชัด เงินพักไว้ที่ Safe Pay จนคุณอนุมัติงานและเห็นโพสต์จริง"
        action={
          <>
            <ButtonLink href="/employer/find" variant="line">
              ให้ AI ช่วยหาคนที่เหมาะ
            </ButtonLink>
            <ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>
          </>
        }
      />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-6 md:gap-5 lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* wide: every filter beside the list */}
        <Card as="aside" aria-label="ตัวกรอง" className="max-lg:hidden lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8.5rem)] lg:overflow-y-auto low:static low:max-h-none">
          {search}
          <div className="mt-5">{filters(true)}</div>
        </Card>

        {/* narrow: the search, one row of categories, and the rest in a sheet */}
        <div className="min-w-0 lg:hidden">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            {search}
            <Button variant="line" aria-haspopup="dialog" onClick={() => setShowFilters(true)} className="!min-h-12">
              <Duo name="filter" size={18} /> ตัวกรอง
              {activeCount > 0 && <span className="tnum">({activeCount})</span>}
            </Button>
          </div>
          <div role="group" aria-label="หมวด" className="no-scrollbar -mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4 py-1.5 sm:-mx-6 sm:px-6">
            {[["", "ทุกหมวด"] as const, ...CATEGORIES].map(([k, name]) => (
              <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory(k)} className={chipClass(category === k, "shrink-0")}>
                {short(name)}
              </button>
            ))}
          </div>
        </div>

        {/* results */}
        <div className="@container min-w-0">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex items-center gap-3">
              <p role="status" className="text-lg font-semibold">
                {data ? `${data.total} บริการ` : error ? "" : "กำลังโหลด"}
              </p>
              {activeCount > 0 && (
                <button type="button" onClick={clear} className="min-h-11 text-sm text-sky-deep hover:text-ink hover:underline">
                  ล้างตัวกรอง
                </button>
              )}
            </div>
            <label className="flex items-center gap-2 whitespace-nowrap text-sm text-n-700">
              เรียงตาม
              <Select value={sort} onChange={(v) => setSort(v as typeof sort)} options={SORTS.map(([v, l]) => [v, l])} small />
            </label>
          </div>
          {error ? (
            <div className="mt-4">
              <Empty icon="search" title="โหลดรายการไม่ได้">
                {error}
              </Empty>
            </div>
          ) : !data ? (
            <TilesSkeleton className={GRID} />
          ) : data.items.length === 0 ? (
            <div className="mt-4">
              <Empty icon="search" title="ยังไม่มีครีเอเตอร์ตรงเงื่อนไขนี้" action={<ButtonLink href="/employer/jobs/new" variant="line">ลงประกาศงาน</ButtonLink>}>
                ลองลดตัวกรอง หรือลงประกาศให้ครีเอเตอร์มายื่นข้อเสนอเอง
              </Empty>
            </div>
          ) : (
            <>
              <ul className={cn(GRID, "transition-opacity", loading && "opacity-60")}>
                {data.items.map((s) => (
                  <ServiceTile key={s.id} s={s} />
                ))}
              </ul>
              <LoadMore more={more} unit="บริการ" />
            </>
          )}
          <SafePayNote />
        </div>
      </div>

      {showFilters && (
        <Modal
          title="ตัวกรอง"
          onClose={() => setShowFilters(false)}
          footer={
            <>
              <Button variant="line" onClick={clear} disabled={!activeCount}>
                ล้างตัวกรอง
              </Button>
              <Button onClick={() => setShowFilters(false)}>{data ? `ดู ${data.total} บริการ` : "ดูบริการ"}</Button>
            </>
          }
        >
          {filters(false)}
        </Modal>
      )}
    </Page>
  );
}

function SafePayNote() {
  return (
    <Card tone="sky" className="mt-4 md:mt-5" aria-labelledby="safe-h">
      <h2 id="safe-h" className="flex items-center gap-2 text-xl font-semibold">
        <Duo name="shield" size={22} /> Safe Pay
      </h2>
      <ol className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2 text-sm text-n-700 @xl:grid-cols-2">
        {[
          `นายจ้างจ่ายราคาแพ็กเกจบวกค่าบริการ ${FEES.buyerPct}%`,
          "เงินพักไว้กับ Edity ระหว่างทำงาน",
          `ไม่ตอบร่างภายใน ${FEES.autoApproveHours} ชม. ระบบอนุมัติให้`,
          `ครีเอเตอร์ได้เงินหลังโพสต์จริง หักค่าบริการ ${FEES.creatorPct}%`,
        ].map((x, i) => (
          <li key={x} className="flex gap-2.5">
            <span aria-hidden className="tnum grid size-5.5 shrink-0 place-items-center rounded-full bg-white text-xs font-medium text-ink">
              {i + 1}
            </span>
            {x}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Filter({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/** one of many, as small pills; the first one lets everything through */
function ChipFilter<T extends string>({ label, all, options, value, onChange, square }: { label: string; all: string; options: (readonly [T, ReactNode, string])[]; value: T | ""; onChange: (v: T | "") => void; square?: boolean }) {
  const pill = "!min-h-9 !px-3 pointer-coarse:!min-h-11";
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={!value} onClick={() => onChange("")} className={chipClass(!value, pill)}>
          {all}
        </button>
        {options.map(([k, text, name]) => (
          <button key={k} type="button" aria-label={name} title={square ? name : undefined} aria-pressed={value === k} onClick={() => onChange(value === k ? "" : k)} className={chipClass(value === k, square ? "!min-h-9 !px-2.5" : pill)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  small,
  label,
}: {
  /** the field's name for screen readers, where no visible label wraps the select */
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: (readonly [string, string])[];
  small?: boolean;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "cursor-pointer appearance-none bg-raise bg-[length:14px] bg-[right_14px_center] bg-no-repeat pr-10 text-ink outline-none transition-[background-color,box-shadow] hover:bg-raise-hover focus-visible:shadow-[inset_0_0_0_2px_var(--ink)]",
        small ? "h-11 w-auto max-w-full rounded-full pl-4 text-sm shadow-raise" : "h-12 w-full rounded-xl pl-4 text-base shadow-[inset_0_0_0_1px_var(--line)]",
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5 8l5 5 5-5' fill='none' stroke='%2316191d' stroke-width='1.8' stroke-linecap='round'/%3E%3C/svg%3E\")",
      }}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

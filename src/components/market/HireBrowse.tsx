"use client";

import { useEffect, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type {
  MarketCategory,
  Paged,
  Platform,
  ServiceCard,
} from "@/lib/api/types";
import { FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Dash } from "@/components/ui/Marks";
import { ServiceCardView } from "./ServiceCard";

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

export function HireBrowse() {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [category, setCategory] = useState<MarketCategory | "">("");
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
  const { data, error, loading } = useApi<Paged<ServiceCard>>(
    `/v1/market/services?${qs}`,
  );
  const activeCount = [
    category,
    platform,
    minFollowers,
    maxPrice,
    verified,
  ].filter(Boolean).length;

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.4rem]">
            จ้างครีเอเตอร์
          </h1>
          <p className="mt-2 max-w-[60ch] text-ink-2">
            เลือกแพ็กเกจที่ราคาชัด เงินพักไว้ที่ Safe Pay จนคุณอนุมัติงานและเห็นโพสต์จริง
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/employer/find" variant="line">
            ให้ AI ช่วยหาคนที่เหมาะ
          </ButtonLink>
          <ButtonLink href="/employer/jobs/new" variant="quiet">
            ลงประกาศงาน
          </ButtonLink>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        {/* filters */}
        <aside
          aria-label="ตัวกรอง"
          className="space-y-6 lg:sticky lg:top-24 lg:self-start"
        >
          <label className="relative block">
            <span className="sr-only">ค้นหา</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหา เช่น สกินแคร์, รีวิวอาหาร"
              className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-[15px] outline-none placeholder:text-muted focus:border-sky-deep"
            />
          </label>
          <button
            type="button"
            aria-expanded={showFilters}
            aria-controls="hire-filters"
            onClick={() => setShowFilters((v) => !v)}
            className="flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[14px] font-medium lg:hidden"
          >
            <SlidersHorizontal size={15} /> ตัวกรอง
            {activeCount > 0 && (
              <span className="tnum text-ink-2">({activeCount})</span>
            )}
          </button>
          <div
            id="hire-filters"
            className={cn("space-y-6", !showFilters && "hidden lg:block")}
          >
            <Filter label="หมวด">
              <Select
                value={category}
                onChange={(v) => setCategory(v as MarketCategory | "")}
                options={[
                  ["", "ทุกหมวด"],
                  ...(Object.entries(MARKET_CATEGORIES) as [string, string][]),
                ]}
              />
            </Filter>
            <Filter label="ช่องทาง">
              <Select
                value={platform}
                onChange={(v) => setPlatform(v as Platform | "")}
                options={[
                  ["", "ทุกช่องทาง"],
                  ...(Object.entries(PLATFORMS) as [string, string][]),
                ]}
              />
            </Filter>
            <Filter label="ผู้ติดตาม">
              <Select
                value={String(minFollowers)}
                onChange={(v) => setMinFollowers(Number(v))}
                options={FOLLOWERS.map(([v, l]) => [String(v), l])}
              />
            </Filter>
            <Filter label="งบต่อชิ้นงาน">
              <Select
                value={String(maxPrice)}
                onChange={(v) => setMaxPrice(Number(v))}
                options={BUDGET.map(([v, l]) => [String(v), l])}
              />
            </Filter>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[14px]">
              <input
                type="checkbox"
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
                className="h-[18px] w-[18px] shrink-0 accent-[var(--ink)]"
              />
              ยืนยันตัวตนแล้วเท่านั้น
            </label>
          </div>
          <SafePayNote className="hidden lg:block" />
        </aside>

        {/* results */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-ink-2">
              {data ? `${data.total} บริการ` : "กำลังโหลด"}
            </p>
            <label className="flex items-center gap-2 whitespace-nowrap text-[14px] text-ink-2">
              เรียงตาม
              <Select
                value={sort}
                onChange={(v) => setSort(v as typeof sort)}
                options={SORTS.map(([v, l]) => [v, l])}
                small
              />
            </label>
          </div>
          {error ? (
            <p className="mt-6 rounded-[14px] border border-dashed border-line p-6 text-ink-2">
              {error}
            </p>
          ) : !data ? (
            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div
                  key={i}
                  className="h-[330px] animate-pulse rounded-[16px] bg-n-100"
                />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="mt-6 rounded-[18px] border border-dashed border-line px-6 py-12 text-center">
              <p className="text-lg font-semibold">ยังไม่มีครีเอเตอร์ตรงเงื่อนไขนี้</p>
              <p className="mt-1 text-ink-2">
                ลองลดตัวกรอง หรือลงประกาศให้ครีเอเตอร์มายื่นข้อเสนอเอง
              </p>
              <ButtonLink href="/employer/jobs/new" className="mt-5">
                ลงประกาศงาน
              </ButtonLink>
            </div>
          ) : (
            <div
              className={cn(
                "mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3",
                loading && "opacity-60",
              )}
            >
              {data.items.map((s) => (
                <ServiceCardView key={s.id} s={s} />
              ))}
            </div>
          )}
          <SafePayNote className="mt-10 lg:hidden" />
        </div>
      </div>
    </div>
  );
}

function SafePayNote({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "border-t border-line-2 pt-5 text-[13px] leading-relaxed text-ink-2",
        className,
      )}
    >
      <p className="font-semibold text-ink">Safe Pay</p>
      <ul className="mt-2 space-y-1.5">
        {[
          `นายจ้างจ่ายราคาแพ็กเกจ + ค่าบริการ ${FEES.buyerPct}%`,
          "เงินพักไว้กับ Edity ระหว่างทำงาน",
          `ไม่ตอบร่างภายใน ${FEES.autoApproveHours} ชม. ระบบอนุมัติให้`,
          `ครีเอเตอร์ได้เงินหลังโพสต์จริง หักค่าบริการ ${FEES.creatorPct}%`,
        ].map((x) => (
          <li key={x} className="flex gap-1.5">
            <Dash /> {x}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-muted">ช่วงทดลอง การชำระเงินเป็นการจำลอง</p>
    </div>
  );
}

function Filter({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">
        {label}
      </span>
      {children}
    </label>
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
        "appearance-none rounded-[12px] border border-line bg-white bg-[length:14px] bg-[right_12px_center] bg-no-repeat pr-9 text-ink outline-none focus:border-sky-deep",
        small
          ? "h-10 w-auto pl-3 text-[14px] sm:h-9"
          : "h-11 w-full pl-3.5 text-[15px]",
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

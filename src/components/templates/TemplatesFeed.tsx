"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type { Paged, Template, TemplateSort } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES, type TemplateCategory } from "@/lib/ai/template-spec";
import { mixCovers } from "@/lib/templates/mix";
import { cn } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Select } from "@/components/market/HireBrowse";
import { StylePacks } from "./StylePacks";
import { TemplateTile } from "./TemplateTile";

const SORTS: { v: TemplateSort; label: string }[] = [
  { v: "recommended", label: "แนะนำ" },
  { v: "popular", label: "ใช้เยอะสุด" },
  { v: "new", label: "ใหม่ล่าสุด" },
  { v: "free", label: "ฟรี" },
  { v: "paid", label: "พรีเมียม" },
];

export function TemplatesFeed() {
  const router = useRouter();
  const styles = useSearchParams().get("tab") === "styles";
  const [category, setCategory] = useState<TemplateCategory | "all">("all");
  const [sort, setSort] = useState<TemplateSort>("recommended");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams({ sort, ...(category !== "all" ? { category } : {}), ...(debounced ? { q: debounced } : {}) });
  const { data, loading, error } = useApi<Paged<Template>>(styles ? null : `/v1/templates?${qs}`);

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-10 pt-8 sm:px-6 md:pt-10 short:pt-5">
      <div className="flex flex-wrap items-end justify-between gap-5 short:flex-nowrap">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">{styles ? "สไตล์ตัดต่อ" : "เทมเพลตวิดีโอ"}</h1>
          <p className="mt-2 max-w-[62ch] text-ink-2">
            {styles ? "เก็บสไตล์ของครีเอเตอร์คนอื่นไว้ในบัญชี แล้วให้ Edity ตัดคลิปของคุณตามสไตล์นั้น" : "หยิบไปใส่คลิปของคุณ ข้อความ เสียง และจังหวะตัดมาครบ"}
          </p>
        </div>
        {!styles && (
          <ButtonLink href="/templates/new">สร้างเทมเพลตด้วย AI</ButtonLink>
        )}
      </div>

      <div className="mt-6 flex gap-6 border-b border-line-2" role="tablist" aria-label="เทมเพลตหรือสไตล์">
        {(
          [
            [false, "เทมเพลต"],
            [true, "สไตล์ตัดต่อ"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={styles === v}
            onClick={() => router.replace(v ? "/templates?tab=styles" : "/templates", { scroll: false })}
            className={cn("-mb-px min-h-11 border-b-2 text-base", styles === v ? "border-ink font-semibold" : "border-transparent text-ink-2 hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </div>

      {styles ? (
        <StylePacks />
      ) : (
        <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="relative w-full sm:w-72">
          <span className="sr-only">ค้นหาเทมเพลต</span>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหา เช่น รีวิวลิป, คาเฟ่"
            className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-base outline-none placeholder:text-muted focus:border-sky-deep"
          />
        </label>
        <div className="sm:ml-auto">
          <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink-2">
            เรียงตาม
            <Select value={sort} onChange={(v) => setSort(v as TemplateSort)} options={SORTS.map((x) => [x.v, x.label])} small />
          </label>
        </div>
      </div>

      <div className="-mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="หมวด">
        {([["all", "ทั้งหมด"], ...Object.entries(TEMPLATE_CATEGORIES)] as [TemplateCategory | "all", string][]).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={category === k}
            onClick={() => setCategory(k)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors pointer-coarse:min-h-11",
              category === k ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2 hover:border-n-400 hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-8" aria-busy={loading}>
        {error ? (
          <p className="text-ink-2">{error}</p>
        ) : !data ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="aspect-[9/16] animate-pulse rounded-xl bg-n-100" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <div className="border-y border-line-2 py-10">
            <p className="text-lg font-semibold">ยังไม่มีเทมเพลตแบบนี้</p>
            <p className="mt-1 text-ink-2">ลองให้ AI วางเทมเพลตจากไอเดียของคุณดู</p>
            <ButtonLink href={`/templates/new${debounced ? `?idea=${encodeURIComponent(debounced)}` : ""}`} className="mt-5">
              สร้างเทมเพลตด้วย AI
            </ButtonLink>
          </div>
        ) : (
          <>
            <p className="tnum mb-4 text-sm text-ink-2">{data.total} เทมเพลต</p>
            <div className={cn("grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6", loading && "opacity-60")}>
              {(sort === "recommended" ? mixCovers(data.items) : data.items).map((t, i) => (
                <TemplateTile key={t.id} t={t} priority={i < 6} />
              ))}
            </div>
          </>
        )}
      </div>
        </>
      )}
    </div>
  );
}

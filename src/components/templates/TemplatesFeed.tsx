"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PAGE, usePages } from "@/lib/api/pages";
import type { Template, TemplateSort } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES, type TemplateCategory } from "@/lib/ai/template-spec";
import { useIntake } from "@/lib/studio/intake";
import { mixCovers } from "@/lib/templates/mix";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { LoadMore } from "@/components/ui/LoadMore";
import { Page, PageHead } from "@/components/ui/PageHead";
import { chipClass, Segmented } from "@/components/ui/Pick";
import { Star } from "@/components/ui/Star";
import { Select } from "@/components/market/HireBrowse";
import { Empty, inputClass } from "@/components/workspace/form";
import { StylePacks } from "./StylePacks";
import { RACK, TemplateTile } from "./TemplateTile";
import { Skeleton } from "@/components/ui/Skeleton";

const SORTS: { v: TemplateSort; label: string }[] = [
  { v: "recommended", label: "แนะนำ" },
  { v: "popular", label: "ใช้เยอะสุด" },
  { v: "new", label: "ใหม่ล่าสุด" },
  { v: "free", label: "ฟรี" },
  { v: "paid", label: "พรีเมียม" },
];

const pagesOf = (all: Template[]) => Array.from({ length: Math.ceil(all.length / PAGE) }, (_, i) => all.slice(i * PAGE, (i + 1) * PAGE));

/** the offer card takes two places of the rack, after this many covers; `dense` closes the gap it can leave */
const OFFER_AFTER = 3;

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
  const { data, loading, error, reload, more } = usePages<Template>(styles ? null : `/v1/templates?${qs}`);
  // mixed page by page, so nothing that is on screen moves when more comes
  const items = data ? (sort === "recommended" ? pagesOf(data.items).flatMap(mixCovers) : data.items) : [];

  return (
    <Page>
      <PageHead
        title={styles ? "สไตล์ตัดต่อ" : "เทมเพลตวิดีโอ"}
        sub={styles ? "เก็บสไตล์ของครีเอเตอร์คนอื่นไว้ในบัญชี แล้วให้ Edity ตัดคลิปของคุณตามสไตล์นั้น" : "หยิบไปใส่คลิปของคุณ ข้อความ เสียง และจังหวะตัดมาครบ"}
        action={!styles && <ButtonLink href="/templates/new">สร้างเทมเพลตด้วย AI</ButtonLink>}
      />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="เทมเพลตหรือสไตล์"
          value={styles ? "styles" : "templates"}
          onChange={(v) => router.replace(v === "styles" ? "/templates?tab=styles" : "/templates", { scroll: false })}
          options={[
            ["templates", "เทมเพลต"],
            ["styles", "สไตล์ตัดต่อ"],
          ]}
          className="max-sm:w-full"
        />
        {!styles && (
          <div className="flex min-w-0 items-center gap-3 max-sm:w-full sm:ml-auto">
            {data && !error && <p className="tnum mr-1 shrink-0 text-sm text-n-700 max-nav:hidden">{data.total.toLocaleString("th-TH")} เทมเพลต</p>}
            <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none lg:w-80">
              <span className="sr-only">ค้นหาเทมเพลต</span>
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหา เช่น รีวิวลิป, คาเฟ่" className={cn(inputClass, "!rounded-full !pl-11")} />
            </label>
            <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-n-700 [&>select]:!h-12 [&>select]:!rounded-full [&>select]:!border-0 [&>select]:!bg-raise [&>select]:!pl-4 [&>select]:shadow-raise">
              <span className="max-md:sr-only">เรียงตาม</span>
              <Select value={sort} onChange={(v) => setSort(v as TemplateSort)} options={SORTS.map((x) => [x.v, x.label])} small />
            </label>
          </div>
        )}
      </div>

      {styles ? (
        <StylePacks />
      ) : (
        <>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6" role="radiogroup" aria-label="หมวด">
            {([["all", "ทั้งหมด"], ...Object.entries(TEMPLATE_CATEGORIES)] as [TemplateCategory | "all", string][]).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={category === k} onClick={() => setCategory(k)} className={chipClass(category === k, "shrink-0")}>
                {label}
              </button>
            ))}
          </div>

          <div className="mt-4" aria-busy={loading}>
            {error ? (
              <Empty icon="templates" title={error} action={<Button variant="line" onClick={reload}>ลองใหม่</Button>} />
            ) : !data ? (
              <div className={RACK}>
                {Array.from({ length: 10 }, (_, i) => (
                  <Skeleton key={i} className="aspect-[9/16]" />
                ))}
              </div>
            ) : data.items.length === 0 ? (
              <Empty
                icon="templates"
                title="ยังไม่มีเทมเพลตแบบนี้"
                action={
                  <ButtonLink variant="line" href={`/templates/new${debounced ? `?idea=${encodeURIComponent(debounced)}` : ""}`}>
                    สร้างเทมเพลตด้วย AI
                  </ButtonLink>
                }
              >
                ลองให้ AI วางเทมเพลตจากไอเดียของคุณดู
              </Empty>
            ) : (
              <>
                <p className="tnum mb-3 text-sm text-ink-2 nav:hidden">{data.total.toLocaleString("th-TH")} เทมเพลต</p>
                <div className={cn(RACK, loading && "opacity-60")}>
                  {items.map((t, i) => (
                    <Fragment key={t.id}>
                      {i === OFFER_AFTER && <FromClip />}
                      <TemplateTile t={t} priority={i < 6} />
                    </Fragment>
                  ))}
                </div>
                <LoadMore more={more} unit="เทมเพลต" />
              </>
            )}
          </div>
        </>
      )}
    </Page>
  );
}

/** no template fits, but there is a clip they like: the studio copies the cut of that one */
function FromClip() {
  const prepare = useIntake((s) => s.prepare);
  return (
    <Link
      href="/studio"
      onClick={() => prepare({ mode: "reference" })}
      className="card-sky group relative col-span-2 flex min-h-56 flex-col overflow-hidden transition-[translate] duration-200 hover:-translate-y-0.5 sm:!p-7"
    >
      <span className="text-xl font-semibold sm:text-2xl">มีคลิปที่ชอบอยู่แล้ว</span>
      <span className="mt-1 max-w-[15rem] text-n-700 sm:max-w-none">ใส่คลิปนั้นเป็นต้นแบบ แล้ว Edity ตัดตามให้</span>
      {/* stands on the bottom edge of the card */}
      <Star size={210} className="absolute -bottom-3 right-3 max-sm:!w-40 sm:right-6" />
    </Link>
  );
}

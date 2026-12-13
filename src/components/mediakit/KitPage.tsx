"use client";

/**
 * A creator's public page as it looks: made for a phone opened from a bio link, wider screens get
 * more columns. It measures its own box (container queries), so the same component is the live
 * preview in Creator Hub. It only shows what the API worked out; a number that is not there is
 * left out, never filled in.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, MapPin, Play } from "lucide-react";
import { DEAL_TYPES, MARKET_CATEGORIES, PLATFORMS, type MediaKitConfig, type PortfolioItem, type PublicMediaKit, type ServiceCard } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";

/** the same as the server's, for a page that was never changed */
export const KIT_DEFAULT: MediaKitConfig = { theme: "clean", accent: "#1E7FC2", layout: "grid", headline: "", showRateCard: true, showStats: true, showInquiry: true, featuredIds: [] };

export const THEMES: Record<MediaKitConfig["theme"], { name: string; vars: Record<string, string> }> = {
  clean: { name: "ขาว", vars: { "--k-bg": "#ffffff", "--k-ink": "#16191d", "--k-soft": "#525c67", "--k-line": "#dfe6ec", "--k-fill": "#f6f9fb" } },
  editorial: { name: "เทาอ่อน", vars: { "--k-bg": "#edf2f6", "--k-ink": "#16191d", "--k-soft": "#4b5560", "--k-line": "#cfd8e0", "--k-fill": "#ffffff" } },
  warm: { name: "โทนอุ่น", vars: { "--k-bg": "#fbf1ea", "--k-ink": "#2a1d16", "--k-soft": "#6b564a", "--k-line": "#e8d6ca", "--k-fill": "#ffffff" } },
  contrast: { name: "พื้นเข้ม", vars: { "--k-bg": "#16191d", "--k-ink": "#ffffff", "--k-soft": "#b4bec8", "--k-line": "#3a424b", "--k-fill": "#262b31" } },
};

/** black or white, whichever reads better on the colour the creator picked */
export function onColour(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0595 ? "#ffffff" : "#16191d";
}

export function KitPage({
  kit,
  onInquire,
  onClip,
  onRates,
  tools,
  preview,
}: {
  kit: PublicMediaKit;
  onInquire?: () => void;
  onClip?: (id: string) => void;
  onRates?: () => void;
  /** buttons above the page that do not print */
  tools?: ReactNode;
  /** inside Creator Hub: nothing plays, leaves the page or sends */
  preview?: boolean;
}) {
  const { creator: cr } = kit;
  const cfg = { ...KIT_DEFAULT, ...(cr.mediaKit ?? {}) };
  const accent = /^#[0-9a-f]{6}$/i.test(cfg.accent) ? cfg.accent : KIT_DEFAULT.accent;
  const vars = { ...THEMES[cfg.theme]?.vars, "--k-accent": accent, "--k-on": onColour(accent) } as CSSProperties;
  const line = cfg.headline || cr.tagline;
  const ask = cfg.showInquiry && !cr.demo;

  // the hub page around the preview has its own heading
  const Name = preview ? "p" : "h1";

  // only what is known: a new creator sees two figures, not four zeros
  const stats = cfg.showStats
    ? [
        kit.totalFollowers > 0 && { n: count(kit.totalFollowers), label: "ผู้ติดตาม", note: cr.platforms.length > 1 ? `รวม ${cr.platforms.length} ช่องทาง` : "" },
        kit.avgViewsComputed > 0 && { n: count(kit.avgViewsComputed), label: "ยอดดูเฉลี่ยต่อคลิป", note: kit.avgViewsFrom === "posts" ? `เฉลี่ยจากโพสต์จริง ${kit.postsCounted} คลิป` : "ตามที่ครีเอเตอร์แจ้ง" },
        cr.completedOrders > 0 && { n: String(cr.completedOrders), label: "งานที่จบบน Edity", note: cr.completedOrders >= 3 ? `ส่งตรงเวลา ${cr.onTimePct}%` : "" },
        cr.reviewCount > 0 && { n: cr.rating.toFixed(1), label: "คะแนนจากลูกค้า", note: `${cr.reviewCount} รีวิว` },
      ].filter((x) => !!x)
    : [];

  return (
    <div style={vars} className={cn("kit-page @container bg-(--k-bg) text-(--k-ink) [print-color-adjust:exact]", preview ? "min-h-full" : "min-h-dvh print:min-h-0")}>
      <div className="mx-auto max-w-[920px] px-4 pb-16 pt-5 @2xl:px-8 print:px-0 print:pb-0 print:pt-0">
        {tools && <div className="mb-4 flex justify-end gap-2 print:hidden">{tools}</div>}

        <header className="flex flex-col items-center text-center @2xl:flex-row @2xl:items-start @2xl:gap-7 @2xl:text-left">
          {cr.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
            <img src={cr.avatar} alt="" className="size-24 shrink-0 rounded-full object-cover @2xl:size-28" />
          ) : (
            <span aria-hidden className="grid size-24 shrink-0 place-items-center rounded-full bg-(--k-accent) text-[2.1rem] font-bold text-(--k-on) @2xl:size-28">
              {cr.name.slice(0, 1)}
            </span>
          )}
          <div className="mt-4 min-w-0 flex-1 @2xl:mt-1">
            <Name className="text-[1.7rem] font-bold leading-tight @2xl:text-[2.1rem]">{cr.name}</Name>
            <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[14px] text-(--k-soft) @2xl:justify-start">
              <span>@{cr.handle}</span>
              {cr.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} /> {cr.city}
                </span>
              )}
              {cr.verified && <span>ยืนยันตัวตนกับ Edity แล้ว</span>}
              {cr.demo && <SampleTag />}
            </p>
            {line && <p className="mx-auto mt-3 max-w-[44ch] text-[17px] font-medium leading-snug @2xl:mx-0">{line}</p>}
            {cr.categories.length > 0 && <p className="mt-2 text-[14.5px] text-(--k-soft)">{cr.categories.map((c) => MARKET_CATEGORIES[c]).join(" · ")}</p>}
            {ask && (
              <button type="button" onClick={onInquire} disabled={preview} className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-full bg-(--k-accent) px-7 text-[16px] font-semibold text-(--k-on) transition-transform active:scale-[0.98] @md:w-auto print:hidden">
                ขอใบเสนอราคา
              </button>
            )}
          </div>
        </header>

        {stats.length > 0 && (
          <dl className={cn("mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-(--k-line) py-5 text-center @2xl:text-left", stats.length >= 4 ? "@2xl:grid-cols-4" : stats.length === 3 ? "@2xl:grid-cols-3" : "")}>
            {stats.map((s) => (
              <div key={s.label} className={cn(stats.length === 3 && "last:col-span-2 @2xl:last:col-span-1", stats.length === 1 && "col-span-2")}>
                <dt className="text-[13.5px] text-(--k-soft)">{s.label}</dt>
                <dd className="tnum text-[1.7rem] font-bold leading-tight">{s.n}</dd>
                {s.note && <dd className="tnum text-[13px] text-(--k-soft)">{s.note}</dd>}
              </div>
            ))}
          </dl>
        )}

        {kit.topClips.length > 0 && (
          <section aria-labelledby="kit-clips" className="mt-9">
            <h2 id="kit-clips" className="text-[1.2rem] font-bold">
              ผลงาน
            </h2>
            <Clips clips={kit.topClips} big={cfg.layout === "spotlight"} preview={preview} onClip={onClip} />
          </section>
        )}

        {kit.services.length > 0 && <Rates services={kit.services} demo={cr.demo} preview={preview} onRates={onRates} />}

        {cr.platforms.length > 0 && (
          <section aria-labelledby="kit-links" className="mt-9">
            <h2 id="kit-links" className="text-[1.2rem] font-bold">
              ช่องทาง
            </h2>
            <ul className="mt-3 grid gap-2 @2xl:grid-cols-2">
              {cr.platforms.map((p) => {
                const inner = (
                  <>
                    <PlatformIcon p={p.platform} size={22} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{PLATFORMS[p.platform]}</span>
                      {cfg.showStats && p.followers > 0 && <span className="tnum block text-[13.5px] text-(--k-soft)">ผู้ติดตาม {count(p.followers)}</span>}
                    </span>
                    {p.url && <ArrowUpRight size={17} className="shrink-0 text-(--k-soft) print:hidden" />}
                  </>
                );
                const box = "flex min-h-14 items-center gap-3 rounded-[14px] border border-(--k-line) bg-(--k-fill) px-4 py-2.5";
                return (
                  <li key={p.platform}>
                    {p.url && !preview ? (
                      <a href={p.url} target="_blank" rel="noreferrer nofollow" className={cn(box, "transition-colors hover:border-(--k-soft)")}>
                        {inner}
                      </a>
                    ) : (
                      <span className={box}>{inner}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {(cr.bio || cr.dealTypes.length > 0) && (
          <section aria-labelledby="kit-about" className="mt-9">
            <h2 id="kit-about" className="text-[1.2rem] font-bold">
              เกี่ยวกับงานที่รับ
            </h2>
            {cr.bio && <p className="mt-2 max-w-[68ch] whitespace-pre-line text-[15.5px] leading-relaxed">{cr.bio}</p>}
            {cr.dealTypes.length > 0 && <p className="mt-3 text-[14.5px] text-(--k-soft)">รับงานแบบ {cr.dealTypes.map((d) => DEAL_TYPES[d]).join(" · ")}</p>}
          </section>
        )}

        {ask && (
          <button type="button" onClick={onInquire} disabled={preview} className="mx-auto mt-10 flex h-12 w-full items-center justify-center rounded-full bg-(--k-accent) px-7 text-[16px] font-semibold text-(--k-on) transition-transform active:scale-[0.98] @md:w-auto print:hidden">
            ขอใบเสนอราคา
          </button>
        )}

        {!kit.hideBranding && (
          <p className="mt-12 border-t border-(--k-line) pt-5 text-center text-[13.5px] text-(--k-soft)">
            ทำมีเดียคิทของคุณฟรีที่{" "}
            {preview ? (
              <span className="font-semibold">Edity</span>
            ) : (
              <Link href="/for-creators" className="font-semibold text-(--k-ink) underline underline-offset-4">
                Edity
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

/** vertical clips; one plays at a time, in the page */
function Clips({ clips, big, preview, onClip }: { clips: PortfolioItem[]; big: boolean; preview?: boolean; onClip?: (id: string) => void }) {
  const [playing, setPlaying] = useState<number | null>(null);
  return (
    <ul className={cn("mt-3 grid grid-cols-2 gap-x-3 gap-y-5 print:grid-cols-6", big ? "@2xl:grid-cols-2 @2xl:gap-x-5" : "@2xl:grid-cols-3 @2xl:gap-x-5")}>
      {clips.map((c, i) => {
        const open = () => {
          if (c.id) onClip?.(c.id);
          if (c.videoUrl) setPlaying(i);
        };
        const still = (
          <>
            {c.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
              <img src={c.thumb} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
            ) : c.videoUrl && !preview ? (
              // no cover picture: the clip's own first moment
              <video src={`${c.videoUrl}#t=0.5`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden className="absolute inset-0 size-full object-cover" />
            ) : (
              <span className="absolute inset-x-3 top-1/2 line-clamp-4 -translate-y-1/2 text-center text-[15px] font-medium text-white">{c.title}</span>
            )}
            {(c.videoUrl || c.url) && (
              <span aria-hidden className="absolute inset-0 m-auto grid size-12 place-items-center rounded-full bg-ink/70 text-white transition-transform group-hover:scale-105 print:hidden">
                {c.videoUrl ? <Play size={20} className="ml-0.5 fill-current" /> : <ArrowUpRight size={20} />}
              </span>
            )}
          </>
        );
        const frame = "group relative block aspect-[9/16] w-full overflow-hidden rounded-[16px] bg-n-800";
        return (
          <li key={c.id ?? i} className={cn("min-w-0 [break-inside:avoid]", big && i === 0 && "col-span-2 mx-auto w-full max-w-[340px] print:col-span-1 print:max-w-none")}>
            {playing === i && c.videoUrl ? (
              <video src={c.videoUrl} poster={c.thumb || undefined} controls autoPlay playsInline className={cn(frame, "object-contain")} />
            ) : preview || (!c.videoUrl && !c.url) ? (
              <span className={frame}>{still}</span>
            ) : c.videoUrl ? (
              <button type="button" onClick={open} aria-label={`เล่นคลิป ${c.title}`} className={frame}>
                {still}
              </button>
            ) : (
              <a href={c.url} target="_blank" rel="noreferrer nofollow" onClick={open} aria-label={`เปิดโพสต์ ${c.title}`} className={frame}>
                {still}
              </a>
            )}
            <p className="mt-2 line-clamp-2 text-[14.5px] font-medium leading-snug">{c.title}</p>
            <p className="tnum text-[13.5px] text-(--k-soft)">
              {PLATFORMS[c.platform]}
              {c.views > 0 && ` · ${count(c.views)} วิว`}
              {c.brand && ` · ${c.brand}`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** what can be hired: prices at a glance, the packages when opened (always open on paper) */
function Rates({ services, demo, preview, onRates }: { services: ServiceCard[]; demo: boolean; preview?: boolean; onRates?: () => void }) {
  const [open, setOpen] = useState<string | null>(services.length === 1 ? services[0].id : null);
  return (
    <section aria-labelledby="kit-rates" className="mt-9">
      <h2 id="kit-rates" className="text-[1.2rem] font-bold">
        เรตการ์ด
      </h2>
      <ul className="mt-3 grid gap-2">
        {services.map((s) => {
          const on = open === s.id;
          return (
            <li key={s.id} className="rounded-[14px] border border-(--k-line) bg-(--k-fill) [break-inside:avoid]">
              <button
                type="button"
                aria-expanded={on}
                onClick={() => {
                  setOpen(on ? null : s.id);
                  if (!on) onRates?.();
                }}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0 flex-1 text-[15.5px] font-semibold leading-snug">{s.title}</span>
                <span className="tnum shrink-0 text-[15px]">
                  {s.packages.length > 1 && <span className="text-[13px] text-(--k-soft)">เริ่ม </span>}
                  {baht(s.startingPrice)}
                </span>
                <ChevronDown size={18} className={cn("shrink-0 text-(--k-soft) transition-transform print:hidden", on && "rotate-180")} />
              </button>
              <div className={cn("px-4 pb-4 print:block", !on && "hidden")}>
                <ul className="divide-y divide-(--k-line) border-t border-(--k-line)">
                  {s.packages.map((p) => (
                    <li key={p.tier} className="flex items-start justify-between gap-4 py-3">
                      <span className="min-w-0">
                        <span className="block text-[15px] font-medium">{p.name}</span>
                        <span className="block text-[14px] text-(--k-soft)">{p.deliverables.join(" · ")}</span>
                        <span className="tnum block text-[13.5px] text-(--k-soft)">
                          ส่งภายใน {p.days} วัน · แก้ได้ {p.revisions} ครั้ง
                          {p.usageRights && ` · ยิงโฆษณา: ${p.usageRights}`}
                        </span>
                      </span>
                      <span className="tnum shrink-0 text-[15.5px] font-semibold">{baht(p.price)}</span>
                    </li>
                  ))}
                </ul>
                {!demo && !preview && (
                  <Link href={`/hire/services/${s.id}`} className="mt-1 inline-flex min-h-11 items-center gap-1 text-[14.5px] font-semibold underline underline-offset-4 print:hidden">
                    จ้างผ่าน Edity เงินพักไว้จนงานเสร็จ <ArrowUpRight size={15} />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

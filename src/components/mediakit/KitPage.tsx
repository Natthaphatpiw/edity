"use client";

/**
 * A creator's public page as it looks: made for a phone opened from a bio link, wider screens get
 * more columns. It measures its own box (container queries), so the same component is the live
 * preview in Creator Hub. It only shows what the API worked out; a number that is not there is
 * left out, never filled in.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Play } from "lucide-react";
import { DEAL_TYPES, MARKET_CATEGORIES, PLATFORMS, type MediaKitConfig, type PlatformStat, type PortfolioItem, type PublicMediaKit, type ServiceCard } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { press } from "@/components/ui/Button";

/** the same as the server's, for a page that was never changed */
export const KIT_DEFAULT: MediaKitConfig = { theme: "clean", accent: "#1E7FC2", layout: "grid", headline: "", showRateCard: true, showStats: true, showInquiry: true, featuredIds: [] };

/** `--k-plate` is the quiet fill inside a card */
export const THEMES: Record<MediaKitConfig["theme"], { name: string; vars: Record<string, string> }> = {
  clean: { name: "ขาว", vars: { "--k-bg": "#ffffff", "--k-ink": "#16191d", "--k-soft": "#555f6b", "--k-line": "#e1e7ed", "--k-fill": "#ffffff", "--k-plate": "#f2f5f8" } },
  editorial: { name: "เทาอ่อน", vars: { "--k-bg": "#f0f3f6", "--k-ink": "#16191d", "--k-soft": "#555f6b", "--k-line": "#e1e7ed", "--k-fill": "#ffffff", "--k-plate": "#eff2f5" } },
  warm: { name: "โทนอุ่น", vars: { "--k-bg": "#fbf1ea", "--k-ink": "#2a1d16", "--k-soft": "#6b564a", "--k-line": "#eddccf", "--k-fill": "#fffdfb", "--k-plate": "#f8ece3" } },
  contrast: { name: "พื้นเข้ม", vars: { "--k-bg": "#16191d", "--k-ink": "#ffffff", "--k-soft": "#b4bec8", "--k-line": "#3a424b", "--k-fill": "#21262b", "--k-plate": "#2d333a" } },
};

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** black or white, whichever reads better on the colour the creator picked */
export function onColour(hex: string) {
  const l = light(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0595 ? "#ffffff" : "#16191d";
}

/** the picked colour as a button: a mid tone goes a shade deeper until white words reach 4.5:1 */
export function buttonColour(hex: string) {
  if (onColour(hex) !== "#ffffff") return hex;
  let c = hex;
  for (let i = 0; i < 12 && 1.05 / (light(c) + 0.05) < 4.5; i++)
    c = `#${[1, 3, 5].map((k) => Math.round(parseInt(c.slice(k, k + 2), 16) * 0.96).toString(16).padStart(2, "0")).join("")}`;
  return c;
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
  const vars = { ...THEMES[cfg.theme]?.vars, "--k-accent": accent, "--k-button": buttonColour(accent), "--k-on": onColour(accent) } as CSSProperties;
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
    <div style={vars} className={cn("kit-page @container relative isolate bg-(--k-bg) text-(--k-ink) [print-color-adjust:exact]", preview ? "min-h-full" : "min-h-dvh print:min-h-0")}>
      {/* the creator's own sky: the colour they picked, fading into the ground */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--k-accent)_38%,var(--k-bg))_0,var(--k-bg)_100%)] print:hidden" />
      <div className="mx-auto max-w-[1160px] px-4 pb-5 pt-5 @2xl:px-8 @4xl:pb-12 print:px-0 print:pb-0 print:pt-0">
        {tools && <div className="mb-4 flex justify-end gap-2 print:hidden">{tools}</div>}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-[340px_minmax(0,1fr)] @4xl:gap-5 print:grid-cols-[minmax(0,1fr)]">
          <header className={cn(CARD, "self-start @4xl:sticky @4xl:top-5 short:static print:static")}>
            <div className="flex items-center gap-4">
              {cr.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
                <img src={cr.avatar} alt="" className="size-20 shrink-0 rounded-full object-cover @2xl:size-24" />
              ) : (
                <span aria-hidden className="grid size-20 shrink-0 place-items-center rounded-full bg-(--k-accent) text-3xl font-semibold text-(--k-on) @2xl:size-24">
                  {cr.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0">
                <Name className="text-2xl font-semibold break-words">{cr.name}</Name>
                <p className="truncate text-sm text-(--k-soft)">@{cr.handle}</p>
                {cr.city && <p className="text-sm text-(--k-soft)">{cr.city}</p>}
                {cr.demo && <SampleTag className="mt-1" />}
              </div>
            </div>
            {line && <p className="mt-4 max-w-[44ch] text-lg font-medium">{line}</p>}
            {cr.categories.length > 0 && <p className="mt-1 text-sm text-(--k-soft)">{cr.categories.map((c) => MARKET_CATEGORIES[c]).join(", ")}</p>}
            {cr.verified && <p className="mt-1 text-sm text-(--k-soft)">ยืนยันตัวตนกับ Edity แล้ว</p>}

            {stats.length > 0 && (
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-(--k-line) pt-4 @2xl:@max-4xl:grid-cols-4 print:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.label} className="flex flex-col">
                    <dt className="text-sm text-(--k-soft)">{s.label}</dt>
                    <dd className="tnum order-first text-2xl font-semibold">{s.n}</dd>
                    {s.note && <dd className="tnum text-xs text-(--k-soft)">{s.note}</dd>}
                  </div>
                ))}
              </dl>
            )}
            {ask && (
              <button type="button" onClick={onInquire} disabled={preview} className={cn(ASK, "mt-5 hidden w-full @4xl:flex print:hidden")}>
                ขอใบเสนอราคา
              </button>
            )}
          </header>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 @4xl:gap-5">
            {kit.topClips.length > 0 && (
              <section aria-labelledby="kit-clips" className={CARD}>
                <h2 id="kit-clips" className="text-xl font-semibold">
                  ผลงาน
                </h2>
                <Clips clips={kit.topClips} big={cfg.layout === "spotlight"} preview={preview} onClip={onClip} />
              </section>
            )}

            {kit.services.length > 0 && <Rates services={kit.services} demo={cr.demo} preview={preview} onRates={onRates} />}

            {cr.platforms.length > 0 && <Channels platforms={cr.platforms} figures={cfg.showStats} preview={preview} />}

            {(cr.bio || cr.dealTypes.length > 0) && (
              <section aria-labelledby="kit-about" className={cn(CARD, "[break-inside:avoid]")}>
                <h2 id="kit-about" className="text-xl font-semibold">
                  เกี่ยวกับงานที่รับ
                </h2>
                {cr.bio && <p className="mt-2 max-w-[66ch] whitespace-pre-line text-base">{cr.bio}</p>}
                {cr.dealTypes.length > 0 && <p className="mt-3 text-sm text-(--k-soft)">รับงานแบบ {cr.dealTypes.map((d) => DEAL_TYPES[d]).join(", ")}</p>}
              </section>
            )}
          </div>
        </div>

        {!kit.hideBranding && (
          <p className="mt-8 text-center text-sm text-(--k-soft)">
            ทำมีเดียคิทของคุณฟรีที่{" "}
            {preview ? (
              <span className="font-medium">Edity</span>
            ) : (
              <Link href="/for-creators" className="inline-flex min-h-11 items-center font-medium text-(--k-ink) underline underline-offset-4">
                Edity
              </Link>
            )}
          </p>
        )}
        {/* one column: asking for a price stays under the thumb the whole way down */}
        {ask && (
          <div className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 mt-5 @4xl:hidden print:hidden">
            <button type="button" onClick={onInquire} disabled={preview} className={cn(ASK, "flex w-full shadow-lift @md:mx-auto @md:w-72")}>
              ขอใบเสนอราคา
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const CARD = "rounded-3xl border border-(--k-line) bg-(--k-fill) p-4.5 shadow-object @2xl:p-6 print:p-4 print:shadow-none";
const ASK = `h-13.5 items-center justify-center rounded-full bg-(--k-button) px-7 text-base font-semibold text-(--k-on) ${press}`;

/** where the audience is, largest first figure as the full bar */
function Channels({ platforms, figures, preview }: { platforms: PlatformStat[]; figures: boolean; preview?: boolean }) {
  const most = Math.max(...platforms.map((p) => p.followers || 0));
  const bars = figures && most > 0 && platforms.filter((p) => p.followers > 0).length > 1;
  return (
    <section aria-labelledby="kit-links" className={cn(CARD, "[break-inside:avoid]")}>
      <h2 id="kit-links" className="text-xl font-semibold">
        ช่องทาง
      </h2>
      <ul className="mt-2 divide-y divide-(--k-line)">
        {platforms.map((p) => {
          const inner = (
            <>
              <PlatformIcon p={p.platform} size={24} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-4">
                  <span className="text-base font-medium">{PLATFORMS[p.platform]}</span>
                  {figures && p.followers > 0 && (
                    <span className="tnum text-sm text-(--k-soft)">
                      ผู้ติดตาม <b className="text-base font-semibold text-(--k-ink)">{count(p.followers)}</b>
                    </span>
                  )}
                </span>
                {bars && (
                  <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-(--k-plate)">
                    <span className="block h-full rounded-full bg-(--k-accent)" style={{ width: `${Math.max(2, ((p.followers || 0) / most) * 100)}%` }} />
                  </span>
                )}
              </span>
              <ArrowUpRight size={17} aria-hidden className={cn("shrink-0 text-(--k-soft) print:hidden", !p.url && "invisible")} />
            </>
          );
          const box = "flex min-h-14 items-center gap-3.5 py-3";
          return (
            <li key={p.platform}>
              {p.url && !preview ? (
                <a href={p.url} target="_blank" rel="noreferrer nofollow" className={cn(box, "-mx-2 rounded-2xl px-2 transition-colors hover:bg-(--k-plate)")}>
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
  );
}

/** vertical clips; one plays at a time, in the page */
function Clips({ clips, big, preview, onClip }: { clips: PortfolioItem[]; big: boolean; preview?: boolean; onClip?: (id: string) => void }) {
  const [playing, setPlaying] = useState<number | null>(null);
  return (
    <ul className={cn("mt-4 grid gap-x-3 gap-y-5 print:grid-cols-6", clips.length === 3 && !big ? "grid-cols-3" : "grid-cols-2", big ? (clips.length > 3 ? "@2xl:grid-cols-4" : "@2xl:grid-cols-3") : "@2xl:grid-cols-3 @2xl:gap-x-4")}>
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
              <span className="absolute inset-x-3 top-1/2 line-clamp-4 -translate-y-1/2 text-center text-base font-medium text-white">{c.title}</span>
            )}
            {(c.videoUrl || c.url) && (
              <span aria-hidden className="absolute inset-0 m-auto grid size-12 place-items-center rounded-full bg-ink/70 text-white transition-transform group-hover:scale-105 print:hidden">
                {c.videoUrl ? <Play size={20} className="ml-0.5 fill-current" /> : <ArrowUpRight size={20} />}
              </span>
            )}
          </>
        );
        const frame = "group relative block aspect-[9/16] w-full overflow-hidden rounded-2xl bg-n-800";
        return (
          <li key={c.id ?? i} className={cn("min-w-0 [break-inside:avoid]", big && i === 0 && "col-span-2 row-span-2 print:col-span-1 print:row-span-1")}>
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
            <p className="mt-2 line-clamp-2 text-sm font-medium">{c.title}</p>
            <p className="tnum text-sm text-(--k-soft)">
              {PLATFORMS[c.platform]}
              {c.views > 0 && ` ${count(c.views)} วิว`}
              {c.brand && <span className="block truncate">{c.brand}</span>}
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
    <section aria-labelledby="kit-rates" className={CARD}>
      <h2 id="kit-rates" className="text-xl font-semibold">
        เรตการ์ด
      </h2>
      <ul className="mt-2 divide-y divide-(--k-line)">
        {services.map((s) => {
          const on = open === s.id;
          return (
            <li key={s.id} className="[break-inside:avoid]">
              <button
                type="button"
                aria-expanded={on}
                onClick={() => {
                  setOpen(on ? null : s.id);
                  if (!on) onRates?.();
                }}
                className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-3.5 text-left transition-colors hover:bg-(--k-plate)"
              >
                <span className="min-w-0 flex-1 text-base font-medium">{s.title}</span>
                <span className="tnum shrink-0 text-lg font-semibold">
                  {s.packages.length > 1 && <span className="text-sm font-normal text-(--k-soft)">เริ่ม </span>}
                  {baht(s.startingPrice)}
                </span>
                <ChevronDown size={18} aria-hidden className={cn("shrink-0 text-(--k-soft) transition-transform print:hidden", on && "rotate-180")} />
              </button>
              <div className={cn("pb-4 print:block", !on && "hidden")}>
                <ul className="divide-y divide-(--k-line) rounded-2xl bg-(--k-plate) px-4">
                  {s.packages.map((p) => (
                    <li key={p.tier} className="flex items-start justify-between gap-4 py-3">
                      <span className="min-w-0">
                        <span className="block text-base font-medium">{p.name}</span>
                        <span className="block text-sm text-(--k-soft)">{p.deliverables.join(", ")}</span>
                        <span className="tnum block text-sm text-(--k-soft)">
                          ส่งภายใน {p.days} วัน แก้ได้ {p.revisions} ครั้ง
                          {p.usageRights && ` ยิงโฆษณา: ${p.usageRights}`}
                        </span>
                      </span>
                      <span className="tnum shrink-0 text-base font-semibold">{baht(p.price)}</span>
                    </li>
                  ))}
                </ul>
                {!demo && !preview && (
                  <Link href={`/hire/services/${s.id}`} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4 print:hidden">
                    จ้างผ่าน Edity เงินพักไว้จนงานเสร็จ <ArrowUpRight size={15} aria-hidden />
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

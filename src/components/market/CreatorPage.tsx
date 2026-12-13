"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { ArrowUpRight, BadgeCheck, Play, Star } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorProfile, PortfolioItem, Review, ServiceCard, Template } from "@/lib/api/types";
import { CONTENT_STYLES, DEAL_TYPES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { AVAILABILITY, LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Mark, SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { TemplateTile } from "@/components/templates/TemplateTile";
import { ServiceCardView } from "./ServiceCard";
import { Stars, Stat } from "./ServiceDetail";

type Data = {
  creator: CreatorProfile;
  services: ServiceCard[];
  reviews: Review[];
  templates: Template[];
  /** the signed-in account owns this profile */
  mine?: boolean;
  /** the signed-in account keeps this creator in its list */
  saved?: boolean;
};

export function CreatorPage() {
  const { id } = useParams<{ id: string }>();
  const userId = useSession((s) => s.user?.id);
  // asked again once the session is known, so "mine" and "saved" are right
  const { data, error } = useApi<Data>(`/v1/market/creators/${id}`, [userId]);
  if (error) return <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">{error}</p>;
  if (!data) return <DetailSkeleton />;
  return <View key={data.creator.id} d={data} />;
}

function View({ d }: { d: Data }) {
  const { creator: c, services, reviews, templates, mine } = d;
  const user = useSession((s) => s.user);
  const path = usePathname();
  const [saved, setSaved] = useState(!!d.saved);
  const [saveErr, setSaveErr] = useState(false);

  const toggleSave = async () => {
    const next = !saved;
    setSaved(next);
    setSaveErr(false);
    try {
      await api(`/v1/employer/saved/${c.id}`, { method: next ? "PUT" : "DELETE" });
    } catch {
      setSaved(!next);
      setSaveErr(true);
    }
  };

  const draft = c.status === "draft";
  const cheapest = services.length ? Math.min(...services.map((s) => s.startingPrice)) : 0;
  const rate = c.rateFrom || cheapest;
  const hasRecord = c.demo || c.completedOrders > 0;
  const av = AVAILABILITY[c.availability ?? "open"];
  const aud = c.audience ?? {};
  const audience = [
    aud.femalePct !== undefined && `ผู้หญิง ${aud.femalePct}%`,
    aud.ages?.length ? `อายุ ${aud.ages.join(", ")} ปี` : "",
    aud.note,
  ].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-ink-2">
        <Link href="/hire" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          จ้างครีเอเตอร์
        </Link>{" "}
        / @{c.handle}
      </nav>

      {mine && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] bg-n-50 px-4 py-3 text-[14.5px]">
          <span>{draft ? "โปรไฟล์นี้ยังเป็นฉบับร่าง มีแค่คุณที่เห็นหน้านี้" : "นี่คือโปรไฟล์ของคุณ แบบที่นายจ้างเห็น"}</span>
          <Link href="/hub/profile" className="font-semibold underline underline-offset-4">
            {draft ? "กรอกต่อใน Creator Hub" : "แก้ไขใน Creator Hub"}
          </Link>
        </p>
      )}

      <header className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex gap-4 sm:gap-5">
          <Initial name={c.name} image={c.avatar} size={76} />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-[1.9rem] font-bold leading-tight">
              {c.name}
              {c.verified && <BadgeCheck size={22} className="text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
              {c.demo && <SampleTag />}
            </h1>
            {c.tagline && <p className="mt-1 text-[16px] font-medium">{c.tagline}</p>}
            <p className="mt-1 text-[14px] text-ink-2">
              @{c.handle}
              {c.city ? ` · ${c.city}` : ""} · {LEVEL_LABEL[c.level]} · เข้าร่วม {thDate(c.joinedAt)}
            </p>
            <p className="mt-3 max-w-[60ch] whitespace-pre-line text-[16px] leading-relaxed">{c.bio}</p>
            <dl className="mt-4 grid gap-x-6 gap-y-1.5 text-[14.5px] sm:grid-cols-[auto_minmax(0,1fr)]">
              {c.categories.length > 0 && (
                <>
                  <dt className="text-ink-2">หมวด</dt>
                  <dd>{c.categories.map((k) => MARKET_CATEGORIES[k]).join(" · ")}</dd>
                </>
              )}
              {c.styles?.length > 0 && (
                <>
                  <dt className="text-ink-2">สไตล์คลิป</dt>
                  <dd>{c.styles.map((k) => CONTENT_STYLES[k]).join(" · ")}</dd>
                </>
              )}
              {c.dealTypes?.length > 0 && (
                <>
                  <dt className="text-ink-2">รับงานแบบ</dt>
                  <dd>{c.dealTypes.map((k) => DEAL_TYPES[k]).join(" · ")}</dd>
                </>
              )}
              {audience.length > 0 && (
                <>
                  <dt className="text-ink-2">คนดู</dt>
                  <dd>{audience.join(" · ")}</dd>
                </>
              )}
            </dl>
          </div>
        </div>

        <div className="self-start rounded-[18px] border border-line bg-white p-5">
          <p className="flex items-center gap-2 text-[15px] font-medium">
            <Mark kind={av.mark} className={cn("h-[18px] w-[18px]", c.availability === "closed" ? "text-n-500" : "text-good")} />
            {av.label}
          </p>
          <p className="tnum mt-2 text-[14.5px] text-ink-2">
            {rate > 0 ? (
              <>
                เริ่มต้น <b className="text-[1.25rem] font-bold text-ink">{baht(rate)}</b> ต่อคลิป
              </>
            ) : (
              "ยังไม่ระบุราคา"
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {services.length > 0 && c.availability !== "closed" && (
              <ButtonLink href="#sv-h" className="flex-1">
                ดูบริการและราคา
              </ButtonLink>
            )}
            {!mine &&
              (user ? (
                <button type="button" onClick={() => void toggleSave()} aria-pressed={saved} className={buttonClass("line", "md", services.length ? "" : "flex-1")}>
                  <Star size={16} className={cn(saved && "fill-current text-star")} />
                  {saved ? "เก็บไว้แล้ว" : "เก็บไว้ดูทีหลัง"}
                </button>
              ) : (
                <ButtonLink href={signInHref(path)} variant="line" className={services.length ? "" : "flex-1"}>
                  <Star size={16} /> เก็บไว้ดูทีหลัง
                </ButtonLink>
              ))}
          </div>
          {saveErr && <p className="mt-2 text-[13.5px] text-bad">เก็บไม่สำเร็จ ลองอีกครั้ง</p>}

          <div className="mt-5 border-t border-line-2 pt-4">
            {c.reviewCount > 0 ? (
              <p className="text-[14px]">
                <Stars value={c.rating} /> <span className="text-ink-2">จาก {c.reviewCount} รีวิว</span>
              </p>
            ) : (
              <p className="text-[14px] text-ink-2">ยังไม่มีรีวิว</p>
            )}
            {c.score !== undefined && (
              <p className="mt-2 text-[14px]">
                Edity Score <b className="tnum text-[17px] font-semibold">{c.score}</b>/100
                <span className="block text-[13px] text-ink-2">คิดจากรีวิว การส่งตรงเวลา และจำนวนงานที่จบบน Edity</span>
              </p>
            )}
            {hasRecord ? (
              <dl className="mt-2 divide-y divide-line-2 border-t border-line-2">
                {c.responseHours > 0 && <Stat label="ตอบกลับใน" value={`~${c.responseHours} ชม.`} />}
                <Stat label="ส่งงานตรงเวลา" value={`${c.onTimePct}%`} />
                <Stat label="งานที่เสร็จ" value={`${c.completedOrders} งาน`} />
                <Stat label="ลูกค้าจ้างซ้ำ" value={`${c.repeatClients} ราย`} />
              </dl>
            ) : (
              <p className="mt-1 text-[14px] text-ink-2">ยังไม่มีงานที่ทำผ่าน Edity ดูผลงานและช่องจริงประกอบการตัดสินใจ</p>
            )}
          </div>
        </div>
      </header>

      {c.platforms.length > 0 && (
        <section className="mt-10" aria-labelledby="ch-h">
          <h2 id="ch-h" className="text-lg font-semibold">
            ช่องทาง
          </h2>
          <ul className="mt-3 grid max-w-[760px] divide-y divide-line-2 border-y border-line-2">
            {c.platforms.map((p) => (
              <li key={p.platform} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <PlatformIcon p={p.platform} size={18} /> {PLATFORMS[p.platform]}
                </p>
                <p className="tnum col-span-2 text-[14.5px] sm:col-span-1">
                  <b className="text-[1.05rem] font-bold">{count(p.followers)}</b> <span className="text-ink-2">ผู้ติดตาม</span>
                  {p.avgViews > 0 && (
                    <>
                      <span className="mx-2 text-n-300">·</span>
                      <b className="font-semibold">{count(p.avgViews)}</b> <span className="text-ink-2">ยอดดูเฉลี่ยต่อคลิป</span>
                    </>
                  )}
                </p>
                {p.url && (
                  <a href={p.url} target="_blank" rel="noreferrer nofollow" className="col-start-2 row-start-1 inline-flex items-center gap-0.5 text-[14px] font-medium text-sky-deep hover:underline sm:col-start-3">
                    เปิดช่อง <ArrowUpRight size={14} />
                  </a>
                )}
              </li>
            ))}
          </ul>
          {!c.demo && <p className="mt-2 text-[13px] text-muted">ตัวเลขผู้ติดตามและคนดูเป็นข้อมูลที่ครีเอเตอร์กรอกเอง เปิดช่องจริงเพื่อตรวจได้</p>}
        </section>
      )}

      {c.portfolio.length > 0 && (
        <section className="mt-10" aria-labelledby="pf-h">
          <h2 id="pf-h" className="text-lg font-semibold">
            ผลงาน
          </h2>
          {c.demo ? (
            <ul className="mt-3 max-w-[640px] divide-y divide-line-2 border-y border-line-2 text-[14px]">
              {c.portfolio.map((p) => (
                <li key={p.title} className="flex items-center gap-3 py-2.5">
                  <PlatformIcon p={p.platform} size={14} />
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  <span className="tnum shrink-0 text-ink-2">{count(p.views)} วิว</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
              {c.portfolio.map((p, i) => (
                <Work key={p.id ?? i} p={p} />
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-12 scroll-mt-24" aria-labelledby="sv-h">
        <h2 id="sv-h" className="scroll-mt-24 text-lg font-semibold">
          บริการ
        </h2>
        {services.length ? (
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <ServiceCardView key={s.id} s={s} demo={c.demo} />
            ))}
          </div>
        ) : (
          <p className="mt-3 max-w-[60ch] text-[14.5px] text-ink-2">
            ยังไม่ได้ลงบริการ ถ้าอยากร่วมงานกับครีเอเตอร์คนนี้{" "}
            <Link href="/employer/jobs/new" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
              ลงประกาศงาน
            </Link>{" "}
            แล้วรอข้อเสนอได้
          </p>
        )}
      </section>

      {templates.length > 0 && (
        <section className="mt-12" aria-labelledby="tp-h">
          <h2 id="tp-h" className="text-lg font-semibold">
            เทมเพลตที่ขาย
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {templates.map((t) => (
              <TemplateTile key={t.id} t={t} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-12" aria-labelledby="rv-h">
        <h2 id="rv-h" className="text-lg font-semibold">
          รีวิวล่าสุด
        </h2>
        {reviews.length ? (
          <ul className="mt-3 max-w-[760px] space-y-5">
            {reviews.map((r) => (
              <li key={r.id} className="border-t border-line-2 pt-4">
                <p className="flex flex-wrap items-center gap-2 text-[14px]">
                  <b className="font-semibold">{r.buyerName}</b>
                  <Stars value={r.rating} size={13} />
                  <span className="text-muted">{thDate(r.at)}</span>
                </p>
                <p className="mt-1.5 text-[15px] leading-relaxed">{r.text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[14.5px] text-ink-2">ยังไม่มีรีวิว รีวิวมาจากนายจ้างที่จ้างผ่าน Edity และงานจบแล้วเท่านั้น</p>
        )}
      </section>
    </div>
  );
}

/** one piece of work: a clip that plays in place when the creator keeps the file with Edity, else a cover and a link out */
function Work({ p }: { p: PortfolioItem }) {
  const [playing, setPlaying] = useState(false);
  return (
    <li className="min-w-0">
      <div className="relative aspect-[9/16] overflow-hidden rounded-[12px] bg-n-100 ring-1 ring-ink/10">
        {playing && p.videoUrl ? (
          <video src={p.videoUrl} poster={p.thumb || undefined} controls autoPlay playsInline className="h-full w-full bg-n-900 object-contain" />
        ) : (
          <>
            {p.thumb ? (
              // eslint-disable-next-line @next/next/no-img-element -- a cover the creator uploaded, served from the API
              <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full place-items-center text-n-400">
                <PlatformIcon p={p.platform} size={28} />
              </span>
            )}
            {p.videoUrl && (
              <button type="button" onClick={() => setPlaying(true)} aria-label={`เล่นคลิป ${p.title}`} className="group absolute inset-0 grid place-items-center">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-ink/75 text-white transition-transform group-hover:scale-105">
                  <Play size={18} fill="currentColor" className="translate-x-px" />
                </span>
              </button>
            )}
          </>
        )}
      </div>
      <p className="mt-1.5 line-clamp-2 text-[13.5px] font-medium leading-snug">{p.title}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-ink-2">
        <span className="inline-flex items-center gap-1">
          <PlatformIcon p={p.platform} size={12} />
          {p.views > 0 ? <span className="tnum">{count(p.views)} ครั้ง</span> : PLATFORMS[p.platform]}
        </span>
        {p.brand && <span className="truncate">{p.brand}</span>}
      </p>
      {p.url && (
        <a href={p.url} target="_blank" rel="noreferrer nofollow" className="mt-0.5 inline-flex items-center gap-0.5 text-[12.5px] font-medium text-sky-deep hover:underline">
          ดูโพสต์จริง <ArrowUpRight size={12} />
        </a>
      )}
    </li>
  );
}

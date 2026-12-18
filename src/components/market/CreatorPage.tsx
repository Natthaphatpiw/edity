"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { Play, Star } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorProfile, PageInfo, PortfolioItem, Review, ServiceCard, Template } from "@/lib/api/types";
import { CONTENT_STYLES, DEAL_TYPES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { AVAILABILITY, LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Card, CardHead, Row } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { Mark, SampleTag } from "@/components/ui/Marks";
import { Page } from "@/components/ui/PageHead";
import { Options } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { SaveBar } from "@/components/ui/SaveBar";
import { RemovedTag } from "@/components/safety/Removed";
import { SafetyMenu } from "@/components/safety/SafetyMenu";
import { TemplateTile } from "@/components/templates/TemplateTile";
import { Face, Verified } from "./Cover";
import { topPlatform } from "./CreatorCard";
import { ReviewList, Stars, WorkRecord } from "./ServiceDetail";
import { Crumb, LEAD, NotHere, PHONE_BAR, REST, SIDE, SPLIT, SplitSkeleton } from "./Shape";
import { ShareButton } from "@/components/ui/CopyButton";

type Data = {
  creator: CreatorProfile;
  services: ServiceCard[];
  reviews: Review[];
  reviewsPage: PageInfo;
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
  if (error)
    return (
      <NotHere icon="users" title="เปิดโปรไฟล์นี้ไม่ได้" action={<ButtonLink href="/hire">ดูครีเอเตอร์คนอื่น</ButtonLink>}>
        {error}
      </NotHere>
    );
  if (!data) return <SplitSkeleton />;
  return <View key={data.creator.id} d={data} />;
}

function View({ d }: { d: Data }) {
  const { creator: c, services, templates, mine } = d;
  const user = useSession((s) => s.user);
  const path = usePathname();
  const router = useRouter();
  const [saved, setSaved] = useState(!!d.saved);
  const [saveErr, setSaveErr] = useState(false);
  const [pick, setPick] = useState((services.find((s) => !s.removedAt) ?? services[0])?.id ?? null);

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
  const closed = c.availability === "closed";
  const onSale = services.filter((s) => !s.removedAt);
  const cheapest = onSale.length ? Math.min(...onSale.map((s) => s.startingPrice)) : 0;
  const rate = c.rateFrom || cheapest;
  const av = AVAILABILITY[c.availability ?? "open"];
  const aud = c.audience ?? {};
  const audience = [aud.femalePct !== undefined && `ผู้หญิง ${aud.femalePct}%`, aud.ages?.length ? `อายุ ${aud.ages.join(", ")} ปี` : "", aud.note].filter(Boolean) as string[];
  const top = topPlatform(c);
  const about = [
    ["หมวด", c.categories.map((k) => MARKET_CATEGORIES[k])],
    ["สไตล์คลิป", (c.styles ?? []).map((k) => CONTENT_STYLES[k])],
    ["รับงานแบบ", (c.dealTypes ?? []).map((k) => DEAL_TYPES[k])],
    ["คนดู", audience],
  ]
    .map(([k, v]) => [k, (v as (string | undefined)[]).filter(Boolean)] as [string, string[]])
    .filter(([, v]) => v.length > 0);

  const keep = (className: string) =>
    user ? (
      <button type="button" onClick={() => void toggleSave()} aria-pressed={saved} className={buttonClass("line", "md", className)}>
        <Star size={16} aria-hidden className={cn(saved && "fill-current text-star")} />
        {saved ? "เก็บไว้แล้ว" : "เก็บไว้ดูทีหลัง"}
      </button>
    ) : (
      <ButtonLink href={signInHref(path)} variant="line" className={className}>
        <Star size={16} aria-hidden /> เก็บไว้ดูทีหลัง
      </ButtonLink>
    );

  return (
    <Page>
      <Crumb href="/hire" up="จ้างครีเอเตอร์">
        @{c.handle}
      </Crumb>

      {mine && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 rounded-2xl bg-white/70 px-4 py-1.5 text-sm">
          <span>{draft ? "โปรไฟล์นี้ยังเป็นฉบับร่าง มีแค่คุณที่เห็นหน้านี้" : "นี่คือโปรไฟล์ของคุณ แบบที่นายจ้างเห็น"}</span>
          <Link href="/hub/profile" className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
            {draft ? "กรอกต่อใน Creator Hub" : "แก้ไขใน Creator Hub"}
          </Link>
        </p>
      )}

      <div className={cn(SPLIT, "!mt-2")}>
        <div className={LEAD}>
          {/* the person */}
          <Card as="article" aria-labelledby="cr-h">
            <div className="flex items-center gap-4 sm:gap-5">
              <Face name={c.name} image={c.avatar} size={88} />
              <div className="min-w-0 flex-1">
                <h1 id="cr-h" className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xl font-semibold md:text-3xl">
                  {c.name}
                  {c.verified && <Verified size={22} />}
                  {c.demo && <SampleTag />}
                </h1>
                <Facts className="mt-1 text-sm text-ink-2">
                  {`@${c.handle}`}
                  {c.city || null}
                  {LEVEL_LABEL[c.level]}
                  {`เข้าร่วม ${thDate(c.joinedAt)}`}
                </Facts>
              </div>
              <div className="-mr-2 flex shrink-0 self-start max-sm:flex-col-reverse">
                {!c.demo && c.status === "published" && <ShareButton icon path={`/hire/creators/${c.handle}`} title={c.name} />}
                {!mine && (
                  <SafetyMenu
                    report={{ target: "user", id: c.id, name: c.name }}
                    reportLabel="รายงานโปรไฟล์นี้"
                    person={c.demo ? undefined : { id: c.id, name: c.name }}
                    onBlocked={() => router.push("/hire")}
                  />
                )}
              </div>
            </div>
            {c.tagline && <p className="mt-5 text-lg font-medium">{c.tagline}</p>}
            <p className={cn("max-w-[66ch] whitespace-pre-line text-base", c.tagline ? "mt-1" : "mt-5")}>{c.bio}</p>

            <dl className="tnum mt-5 grid grid-cols-3 gap-x-4">
              {top && (
                <Figure n={count(top.followers)} sub={PLATFORMS[top.platform]}>
                  ผู้ติดตาม
                </Figure>
              )}
              {top && top.avgViews > 0 && <Figure n={count(top.avgViews)}>ยอดดูเฉลี่ยต่อคลิป</Figure>}
              <Figure
                n={
                  c.reviewCount > 0 ? (
                    <>
                      <Star size={20} aria-hidden className="fill-current text-star" />
                      {c.rating.toFixed(1)}
                    </>
                  ) : (
                    "ใหม่"
                  )
                }
              >
                {c.reviewCount > 0 ? `จาก ${c.reviewCount} รีวิว` : "ยังไม่มีรีวิว"}
              </Figure>
            </dl>

            {about.length > 0 && (
              <dl className="mt-5 grid gap-x-6 border-t border-line-2 pt-4 text-base sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-2">
                {about.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-sm text-ink-2 sm:pt-0.5">{k}</dt>
                    <dd className="max-sm:mb-2.5">{v.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>

          {c.portfolio.length > 0 && (
            <Card aria-labelledby="pf-h">
              <CardHead id="pf-h" title="ผลงาน" />
              {c.demo ? (
                <ul className="mt-1 divide-y divide-line-2">
                  {c.portfolio.map((p) => (
                    <li key={p.title}>
                      <Row media={<PlatformIcon p={p.platform} size={22} />} title={p.title} right={<span className="tnum text-sm text-ink-2">{count(p.views)} วิว</span>} />
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className={cn("mt-4 grid gap-x-3 gap-y-5 @lg:grid-cols-3 @lg:gap-x-4", c.portfolio.length === 3 ? "grid-cols-3" : "grid-cols-2", c.portfolio.length > 3 && "@3xl:grid-cols-4")}>
                  {c.portfolio.map((p, i) => (
                    <Work key={p.id ?? i} p={p} />
                  ))}
                </ul>
              )}
            </Card>
          )}

          {c.platforms.length > 0 && (
            <Card aria-labelledby="ch-h">
              <CardHead id="ch-h" title="ช่องทาง" />
              <ul className="mt-1 divide-y divide-line-2">
                {c.platforms.map((p) => (
                  <li key={p.platform} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1 py-3 @xl:grid-cols-[auto_minmax(0,1fr)_7rem_9rem_5rem]">
                    <PlatformIcon p={p.platform} size={24} />
                    <p className="text-base font-medium">{PLATFORMS[p.platform]}</p>
                    <p className="tnum col-start-2 text-sm @xl:col-start-3 @xl:text-right">
                      <b className="text-lg font-semibold">{count(p.followers)}</b> <span className="text-ink-2 @xl:block">ผู้ติดตาม</span>
                    </p>
                    {p.avgViews > 0 && (
                      <p className="tnum col-start-2 text-sm @xl:col-start-4 @xl:text-right">
                        <b className="text-lg font-semibold">{count(p.avgViews)}</b> <span className="text-ink-2 @xl:block">ยอดดูเฉลี่ยต่อคลิป</span>
                      </p>
                    )}
                    {p.url && (
                      <a href={p.url} target="_blank" rel="noreferrer nofollow" className="col-start-3 row-start-1 inline-flex min-h-11 items-center justify-self-end text-sm text-sky-deep hover:text-ink hover:underline @xl:col-start-5">
                        เปิดช่อง
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              {!c.demo && <p className="mt-2 text-sm text-ink-2">ตัวเลขผู้ติดตามและคนดูเป็นข้อมูลที่ครีเอเตอร์กรอกเอง เปิดช่องจริงเพื่อตรวจได้</p>}
            </Card>
          )}
        </div>

        {/* hire: what they sell, from how much, and the way on */}
        <aside className={cn(SIDE, "grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5", services.length < 3 && "lg:sticky lg:top-28 low:static")}>
          <Card aria-labelledby="sv-h">
            <h2 id="sv-h" className="scroll-mt-28 text-xl font-semibold">
              บริการ
            </h2>
            <p className="mt-1 flex items-center gap-2 text-sm">
              <Mark kind={av.mark} className={cn("size-[18px]", closed ? "text-n-500" : "text-good")} />
              {av.label}
            </p>
            <p className="tnum mt-2 text-sm text-ink-2">
              {rate > 0 ? (
                <>
                  เริ่มต้น <b className="text-2xl font-semibold text-ink">{baht(rate)}</b> ต่อคลิป
                </>
              ) : (
                "ยังไม่ระบุราคา"
              )}
            </p>
            {services.length > 0 ? (
              <>
                <Options
                  label="บริการ"
                  className="mt-4 sm:max-lg:grid-cols-2 lg:!grid-cols-[minmax(0,1fr)]"
                  value={pick}
                  onChange={setPick}
                  options={services.map((s) => ({
                    key: s.id,
                    title: s.title,
                    text: s.removedAt ? (
                      <RemovedTag className="mt-1" />
                    ) : (
                      <span className="flex items-center gap-2">
                        {s.platforms.slice(0, 4).map((p) => (
                          <PlatformIcon key={p} p={p} size={15} />
                        ))}
                        {s.reviewCount > 0 ? (
                          <>
                            <Stars value={s.rating} size={13} /> ({s.reviewCount})
                          </>
                        ) : (
                          "ยังไม่มีรีวิว"
                        )}
                      </span>
                    ),
                    foot: (
                      <span className="tnum text-lg font-semibold text-ink">
                        <span className="text-xs font-normal text-ink-2">เริ่มต้น </span>
                        {baht(s.startingPrice)}
                      </span>
                    ),
                  }))}
                />
                <ButtonLink href={`/hire/services/${pick}`} size="lg" variant={closed ? "line" : "ink"} className="mt-4 w-full">
                  ดูแพ็กเกจ
                </ButtonLink>
              </>
            ) : (
                <p className="mt-3 text-sm text-ink-2">
                  ยังไม่ได้ลงบริการ ถ้าอยากร่วมงานกับครีเอเตอร์คนนี้{" "}
                  <Link href="/employer/jobs/new" className="font-medium text-sky-deep hover:text-ink hover:underline">
                    ลงประกาศงาน
                  </Link>{" "}
                  แล้วรอข้อเสนอได้
                </p>
            )}
            {!mine && keep("mt-2.5 w-full")}
            {saveErr && (
              <p role="alert" className="mt-2 text-sm text-bad">
                เก็บไม่สำเร็จ ลองอีกครั้ง
              </p>
            )}
            {services.length > 0 && (
              <p className="mt-4 flex gap-2.5 text-sm text-ink-2">
                <Duo name="shield" size={20} className="shrink-0" /> เงินพักไว้ที่ Safe Pay จนคุณอนุมัติงานและเห็นโพสต์จริง
              </p>
            )}
          </Card>
          <WorkRecord c={c} />
        </aside>

        <div className={REST}>
          {templates.length > 0 && (
            <Card aria-labelledby="tp-h">
              <CardHead id="tp-h" title="เทมเพลตที่ขาย" />
              <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 @lg:grid-cols-3 @lg:gap-x-4 @3xl:grid-cols-4">
                {templates.map((t) => (
                  <TemplateTile key={t.id} t={t} />
                ))}
              </div>
            </Card>
          )}
          <ReviewList creatorId={c.id} first={d.reviews} page={d.reviewsPage} />
        </div>
      </div>

      {services.length > 0 && !closed && (
        <SaveBar className={PHONE_BAR}>
          <span className="tnum min-w-0 text-sm leading-tight text-ink-2">
            เริ่มต้น <b className="text-lg font-semibold text-ink">{baht(rate)}</b>
          </span>
          <ButtonLink href="#sv-h" className="ml-auto shrink-0">
            ดูบริการและราคา
          </ButtonLink>
        </SaveBar>
      )}
    </Page>
  );
}

function Figure({ n, sub, children }: { n: React.ReactNode; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-ink-2">
        {children}
        {sub && <span className="block text-xs">{sub}</span>}
      </dt>
      <dd className="order-first flex items-center gap-1.5 text-2xl font-semibold">{n}</dd>
    </div>
  );
}

/** one piece of work: a clip that plays in place when the creator keeps the file with Edity, else a cover and a link out */
function Work({ p }: { p: PortfolioItem }) {
  const [playing, setPlaying] = useState(false);
  return (
    <li className="min-w-0">
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-n-100">
        {playing && p.videoUrl ? (
          <video src={p.videoUrl} poster={p.thumb || undefined} controls autoPlay playsInline className="h-full w-full bg-n-800 object-contain" />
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
                <span className="grid size-12 place-items-center rounded-full bg-white/90 text-ink shadow-knob transition-transform group-hover:scale-105">
                  <Play size={18} fill="currentColor" className="translate-x-px" />
                </span>
              </button>
            )}
          </>
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-medium">{p.title}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-2">
        <span className="inline-flex items-center gap-1">
          <PlatformIcon p={p.platform} size={12} />
          {p.views > 0 ? <span className="tnum">{count(p.views)} ครั้ง</span> : PLATFORMS[p.platform]}
        </span>
        {p.brand && <span className="truncate">{p.brand}</span>}
      </p>
      {p.url && (
        <a href={p.url} target="_blank" rel="noreferrer nofollow" className="inline-flex min-h-9 items-center text-sm text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
          ดูโพสต์จริง
        </a>
      )}
    </li>
  );
}

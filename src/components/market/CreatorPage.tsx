"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import type {
  CreatorProfile,
  Review,
  ServiceCard,
  Template,
} from "@/lib/api/types";
import { MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { LEVEL_LABEL } from "@/lib/market/labels";
import { count, thDate } from "@/lib/util/format";
import { SampleTag } from "@/components/ui/Marks";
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
};

export function CreatorPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useApi<Data>(`/v1/market/creators/${id}`);
  if (error)
    return (
      <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">
        {error}
      </p>
    );
  if (!data) return <DetailSkeleton />;
  const { creator: c, services, reviews, templates } = data;

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-muted">
        <Link href="/hire" className="hover:text-ink hover:underline">
          จ้างครีเอเตอร์
        </Link>{" "}
        / @{c.handle}
      </nav>

      <header className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex gap-5">
          <Initial name={c.name} size={76} />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-[1.9rem] font-bold leading-tight">
              {c.name}
              {c.verified && (
                <BadgeCheck
                  size={22}
                  className="text-sky-deep"
                  aria-label="ยืนยันตัวตนแล้ว"
                />
              )}
              {c.demo && <SampleTag />}
            </h1>
            <p className="mt-1 text-[14px] text-ink-2">
              @{c.handle} · {c.city} · {LEVEL_LABEL[c.level]} · เข้าร่วม{" "}
              {thDate(c.joinedAt)}
            </p>
            <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed">
              {c.bio}
            </p>
            <p className="mt-3 flex flex-wrap gap-1.5">
              {c.categories.map((k) => (
                <span
                  key={k}
                  className="rounded-full bg-n-50 px-2.5 py-0.5 text-[13px] ring-1 ring-line"
                >
                  {MARKET_CATEGORIES[k]}
                </span>
              ))}
            </p>
          </div>
        </div>
        <div className="self-start rounded-[18px] border border-line bg-white p-5">
          <p className="flex items-center justify-between gap-2 text-[14px]">
            <span>
              <Stars value={c.rating} />{" "}
              <span className="text-ink-2">จาก {c.reviewCount} รีวิว</span>
            </span>
            {c.demo && <SampleTag />}
          </p>
          <dl className="mt-3 divide-y divide-line-2 border-y border-line-2">
            <Stat label="ตอบกลับใน" value={`~${c.responseHours} ชม.`} />
            <Stat label="ส่งงานตรงเวลา" value={`${c.onTimePct}%`} />
            <Stat label="งานที่เสร็จ" value={`${c.completedOrders} งาน`} />
            <Stat label="ลูกค้าจ้างซ้ำ" value={`${c.repeatClients} ราย`} />
          </dl>
        </div>
      </header>

      <section className="mt-10" aria-labelledby="ch-h">
        <h2 id="ch-h" className="text-lg font-semibold">
          ช่องทาง
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {c.platforms.map((p) => (
            <li
              key={p.platform}
              className="rounded-[14px] border border-line bg-white px-4 py-3"
            >
              <p className="flex items-center gap-1.5 text-[14px] font-medium">
                <PlatformIcon p={p.platform} size={16} />{" "}
                {PLATFORMS[p.platform]}
              </p>
              <p className="tnum mt-1 text-[1.3rem] font-bold leading-none">
                {count(p.followers)}
              </p>
              <p className="tnum mt-1 text-[12px] text-muted">
                ผู้ติดตาม · วิวเฉลี่ย {count(p.avgViews)}
              </p>
            </li>
          ))}
        </ul>
      </section>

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
                  <span className="tnum shrink-0 text-ink-2">
                    {count(p.views)} วิว
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
              {c.portfolio.map((p) => (
                <figure key={p.title}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.thumb}
                    alt=""
                    className="aspect-[9/16] w-full rounded-[12px] object-cover ring-1 ring-ink/10"
                  />
                  <figcaption className="mt-1 text-[12px] leading-snug">
                    <span className="line-clamp-1">{p.title}</span>
                    <span className="flex items-center gap-1 text-muted">
                      <PlatformIcon p={p.platform} size={11} /> {count(p.views)}{" "}
                      วิว
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="mt-12" aria-labelledby="sv-h">
        <h2 id="sv-h" className="text-lg font-semibold">
          บริการ
        </h2>
        {services.length ? (
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <ServiceCardView key={s.id} s={s} demo={c.demo} />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-[14px] text-ink-2">ยังไม่ได้เปิดบริการ</p>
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
      </section>
    </div>
  );
}

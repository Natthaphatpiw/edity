"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Star } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useRest } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type {
  CreatorProfile,
  EmployerPlanId,
  EmployerPlanInfo,
  Order,
  PackageTier,
  PageInfo,
  Review,
  Service,
  ServiceCard,
} from "@/lib/api/types";
import { AD_RIGHTS_DAYS, FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Pair } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { Dash, SampleTag } from "@/components/ui/Marks";
import { Page } from "@/components/ui/PageHead";
import { Options } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { SaveBar } from "@/components/ui/SaveBar";
import { Field, Switch, areaClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { AdRightsPicker } from "@/components/deals/shared";
import { Removed } from "@/components/safety/Removed";
import { ReportButton, SafetyMenu } from "@/components/safety/SafetyMenu";
import { Face, Verified } from "./Cover";
import { SampleCover } from "./SampleCover";
import { ServiceRows } from "./ServiceCard";
import { Crumb, LEAD, NotHere, PHONE_BAR, REST, SIDE, SPLIT, SplitSkeleton } from "./Shape";
import { useSubmit } from "@/lib/util/use-submit";
import { ShareButton } from "@/components/ui/CopyButton";

type Data = {
  service: Service;
  /** the API adds the Edity score once there are enough finished orders */
  creator: CreatorProfile & { score?: number };
  reviews: Review[];
  reviewsPage: PageInfo;
  /** averages over every review, not only those on screen */
  reviewScores: Review["scores"] | null;
  more: ServiceCard[];
  similar: ServiceCard[];
};

/** the ad rights a package already talks about, as one of the lengths an order can hold */
function packageRights(text: string): number {
  if (/1\s*ปี|365/.test(text)) return 365;
  const days = Number(/(\d+)\s*วัน/.exec(text)?.[1] ?? 0);
  return AD_RIGHTS_DAYS.findLast((d) => d <= days) ?? 0;
}

export function ServiceDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useApi<Data>(`/v1/market/services/${id}`);
  if (error)
    return (
      <NotHere icon="briefcase" title="เปิดบริการนี้ไม่ได้" action={<ButtonLink href="/hire">ดูบริการอื่น</ButtonLink>}>
        {error}
      </NotHere>
    );
  if (!data) return <SplitSkeleton />;
  return <View d={data} />;
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-1">
      <Star size={size} className="fill-current text-star" aria-hidden />
      <b className="tnum font-semibold">{value.toFixed(1)}</b>
    </span>
  );
}

function View({ d }: { d: Data }) {
  const { service: s, creator: c } = d;
  const router = useRouter();
  const user = useSession((st) => st.user);
  const [tier, setTier] = useState<PackageTier>(s.packages[0]?.tier ?? "basic");
  const [note, setNote] = useState("");
  const { busy, error, run } = useSubmit();
  const pkg = s.packages.find((p) => p.tier === tier) ?? s.packages[0];
  const [handoff, setHandoff] = useState(false);
  // null = whatever the chosen package includes
  const [adDays, setAdDays] = useState<number | null>(null);
  const included = packageRights(pkg.usageRights);
  const days = adDays ?? included;
  // brands on a paid plan pay a smaller fee
  const plan = useApi<{ plan: EmployerPlanId; plans: Record<EmployerPlanId, EmployerPlanInfo> }>(user ? "/v1/employer/plan" : null, [user?.id]).data;
  const feePct = plan?.plans[plan.plan]?.buyerFeePct ?? FEES.buyerPct;
  const work = pkg.price + (handoff ? FEES.editableHandoffThb : 0);
  const fee = Math.round((work * feePct) / 100);
  // the public profile leaves the owner's account id out, so compare profiles
  const ownService = !!user?.creatorId && user.creatorId === c.id;

  const order = async () => {
    await run(async () => {
      const r = await api<Order | { order: Order }>("/v1/market/orders", {
        body: { serviceId: s.id, tier, note: note.trim() || undefined, editableHandoff: handoff, sparkAdsDays: days },
      });
      router.push(`/orders/${"order" in r ? r.order.id : r.id}`);
    }, "leave");
  };

  const total = work + fee;
  /** the one main action; a phone gets it in the bar at the bottom, wider screens in the card */
  const main = (className: string) =>
    user ? (
      <Button className={className} size="lg" onClick={() => void order()} busy={busy}>
        จ้างแพ็กเกจนี้ ไปชำระเงิน
      </Button>
    ) : (
      <ButtonLink href={signInHref(`/hire/services/${s.id}`)} className={className} size="lg">
        เข้าสู่ระบบเพื่อจ้าง
      </ButtonLink>
    );

  return (
    <Page>
      <Crumb href="/hire" up="จ้างครีเอเตอร์">
        {MARKET_CATEGORIES[s.category]}
      </Crumb>

      {s.removedAt && <Removed what="service" className="mb-4 mt-2" />}

      <div className={cn(SPLIT, "!mt-2")}>
        <div className={LEAD}>
          <Card as="article" aria-labelledby="svc-h">
            <div className="flex items-start justify-between gap-3">
              <h1 id="svc-h" className="min-w-0 text-2xl font-semibold md:text-3xl">
                {s.title}
              </h1>
              <div className="-mr-2 -mt-1 flex shrink-0">
                {!c.demo && !s.removedAt && s.status === "published" && <ShareButton icon path={`/hire/services/${s.id}`} title={s.title} />}
                {!ownService && (
                  <SafetyMenu
                    report={{ target: "service", id: s.id, name: s.title }}
                    reportLabel="รายงานบริการนี้"
                    person={c.demo ? undefined : { id: c.id, name: c.name }}
                    onBlocked={() => router.push("/hire")}
                  />
                )}
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Face name={c.name} image={c.avatar} size={48} />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <Link href={`/hire/creators/${c.id}`} className="-my-2.5 inline-block py-2.5 text-base font-medium hover:underline">
                    {c.name}
                  </Link>
                  {c.verified && <Verified />}
                  {c.demo && <SampleTag className="ml-1" />}
                </p>
                <Facts className="text-sm text-ink-2">
                  {LEVEL_LABEL[c.level]}
                  {s.reviewCount > 0 ? (
                    <>
                      <Stars value={s.rating} /> ({s.reviewCount} รีวิว)
                    </>
                  ) : (
                    "ยังไม่มีรีวิว"
                  )}
                </Facts>
              </div>
            </div>

            {(c.demo || s.cover) && (
              <div className={cn("mt-5 overflow-hidden rounded-2xl bg-n-100", c.demo ? "aspect-[5/2] @2xl:aspect-[9/2]" : "aspect-[16/9]")}>
                {c.demo ? (
                  <SampleCover category={s.category} line={`@${c.handle}`} size={21} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.cover} alt="" className="h-full w-full object-cover" />
                )}
              </div>
            )}

            {!c.demo && c.portfolio.length > 0 && (
              <div className="no-scrollbar -mx-4.5 mt-5 flex gap-3 overflow-x-auto px-4.5 sm:-mx-6 sm:px-6">
                {c.portfolio.map((p, i) => (
                  <figure key={p.id ?? i} className="w-[132px] shrink-0">
                    {p.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumb} alt="" className="aspect-[9/16] w-full rounded-2xl object-cover" />
                    ) : (
                      <span className="grid aspect-[9/16] w-full place-items-center rounded-2xl bg-n-100 text-n-400">
                        <PlatformIcon p={p.platform} size={24} />
                      </span>
                    )}
                    <figcaption className="mt-1.5 text-sm">
                      <span className="line-clamp-1">{p.title}</span>
                      <span className="tnum flex items-center gap-1 text-xs text-ink-2">
                        <PlatformIcon p={p.platform} size={12} /> {count(p.views)} วิว
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </Card>

          <Card aria-labelledby="pkg-h">
            <CardHead id="pkg-h" title="แพ็กเกจ" />
            <Options
              label="แพ็กเกจ"
              className={cn("mt-4", s.packages.length > 2 ? "@3xl:grid-cols-3" : s.packages.length === 1 && "!grid-cols-[minmax(0,1fr)]")}
              value={pkg.tier}
              onChange={setTier}
              options={s.packages.map((p) => ({
                key: p.tier,
                title: p.name,
                text: (
                  <>
                    <span className="tnum my-0.5 block text-2xl font-semibold text-ink">{baht(p.price)}</span>
                    ส่งงานใน {p.days} วัน แก้ได้ {p.revisions} ครั้ง
                  </>
                ),
              }))}
            />
            <p className="mt-5 text-base">{pkg.description}</p>
            <ul className="mt-2 space-y-1.5 text-base">
              {pkg.deliverables.map((x) => (
                <li key={x} className="flex gap-2.5">
                  <Dash /> {x}
                </li>
              ))}
              {pkg.usageRights && (
                <li className="flex gap-2.5 text-ink-2">
                  <Dash /> สิทธิ์นำคลิปไปยิงแอด: {pkg.usageRights}
                </li>
              )}
            </ul>

            {!ownService && (
              <div className="mt-6 grid gap-5 border-t border-line-2 pt-5">
                <AdRightsPicker value={days} onChange={setAdDays} hint={days > included ? "นานกว่าที่แพ็กเกจนี้รวมไว้ คุยกับครีเอเตอร์ในแชตของออเดอร์ก่อนชำระเงิน" : undefined} />
                <Switch
                  checked={handoff}
                  onChange={setHandoff}
                  label={`รับไฟล์โปรเจกต์ด้วย +${baht(FEES.editableHandoffThb)}`}
                  sub="เปิดใน Edity แล้วแก้ข้อความ ราคา หรือช่วงเปิดคลิปเองได้ โดยไม่ต้องถ่ายใหม่"
                />
                <Field label="บอกครีเอเตอร์เพิ่ม" optional>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="สินค้า จุดขาย คำที่ห้ามพูด วันที่อยากให้โพสต์" className={areaClass} />
                </Field>
              </div>
            )}
          </Card>
        </div>

        {/* what it comes to, and the way on */}
        <Card as="aside" tone="sky" aria-label="สรุปราคา" className={cn(SIDE, "lg:sticky lg:top-28 low:static")}>
          {ownService ? (
            <>
              <p className="tnum text-3xl font-semibold">{baht(pkg.price)}</p>
              <p className="mt-1 text-base text-n-700">{s.removedAt ? "บริการนี้ไม่ได้ขายอยู่" : "นี่คือบริการของคุณ"}</p>
            </>
          ) : (
            <>
              <p className="text-lg font-medium">{pkg.name}</p>
              <dl className="mt-1 divide-y divide-line">
                <Pair name="ราคาแพ็กเกจ">{baht(pkg.price)}</Pair>
                {handoff && <Pair name="ไฟล์โปรเจกต์">{baht(FEES.editableHandoffThb)}</Pair>}
                <Pair name={`ค่าบริการ Safe Pay ${feePct}%`}>{baht(fee)}</Pair>
                <Pair name="รวมที่ต้องชำระ" strong>
                  <span className="text-2xl">{baht(total)}</span>
                </Pair>
              </dl>
              {main("mt-3 w-full max-lg:hidden short:!inline-flex")}
              <Problem className="mt-3">{error}</Problem>
              <p className="mt-3 text-sm text-n-700">ยังไม่ตัดเงินตอนนี้ หน้าถัดไปมีข้อตกลงของงานให้อ่านก่อนชำระเข้า Safe Pay ครีเอเตอร์ได้รับเงินเมื่อคุณยืนยันงาน</p>
            </>
          )}
        </Card>

        <div className={REST}>
          <Card aria-labelledby="desc-h">
            <CardHead id="desc-h" title="รายละเอียดงาน" />
            <p className="mt-2 max-w-[68ch] whitespace-pre-line text-base">{s.description}</p>
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
              ลงที่
              {s.platforms.map((p) => (
                <span key={p} className="flex items-center gap-1.5 text-ink">
                  <PlatformIcon p={p} size={16} decor /> {PLATFORMS[p]}
                </span>
              ))}
            </p>
          </Card>

          {s.faq.length > 0 && (
            <Card aria-labelledby="faq-h">
              <CardHead id="faq-h" title="คำถามที่พบบ่อย" />
              <dl className="mt-2 divide-y divide-line-2">
                {s.faq.map((f) => (
                  <div key={f.q} className="py-3.5 last:pb-0">
                    <dt className="text-base font-medium">{f.q}</dt>
                    <dd className="mt-0.5 max-w-[68ch] text-base text-ink-2">{f.a}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}

          <ReviewList creatorId={c.id} first={d.reviews} page={d.reviewsPage} scores={d.reviewScores} />
          <WorkRecord c={c} person />
        </div>
      </div>

      {(d.more.length > 0 || d.similar.length > 0) && (
        <section className="mt-9" aria-labelledby="more-h">
          <h2 id="more-h" className="text-xl font-semibold">
            {d.more.length ? `บริการอื่นของ ${c.name}` : "บริการใกล้เคียง"}
          </h2>
          <ServiceRows items={(d.more.length ? d.more : d.similar).slice(0, 4)} className="mt-3" />
        </section>
      )}

      {!ownService && (
        <SaveBar className={PHONE_BAR}>
          <span className="tnum min-w-0 text-lg leading-tight font-semibold">{baht(total)}</span>
          {main("ml-auto !h-12 shrink-0 !px-5 !text-base")}
        </SaveBar>
      )}
    </Page>
  );
}

const SUB = { response: "ตอบไว", service: "บริการ", skill: "ฝีมือ", value: "คุ้มราคา" } as const;

/** what people who hired said, starting with the page that came with the profile; `scores` adds the average for each side of the work */
export function ReviewList({ creatorId, first, page, scores }: { creatorId: string; first: Review[]; page: PageInfo; scores?: Review["scores"] | null }) {
  const { items: reviews, more } = useRest<Review>(`/v1/market/creators/${creatorId}/reviews`, { items: first, page });
  return (
    <Card aria-labelledby="rev-h">
      <CardHead id="rev-h" title={<>รีวิวล่าสุด {more.total > 0 && <span className="tnum font-normal text-ink-2">{more.total.toLocaleString("th-TH")}</span>}</>} />
      {reviews.length === 0 && <p className="mt-1 text-sm text-ink-2">ยังไม่มีรีวิว รีวิวมาจากนายจ้างที่จ้างผ่าน Edity และงานจบแล้วเท่านั้น</p>}
      {scores && (
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl bg-n-100 px-4 py-3.5 @xl:grid-cols-4">
          {(Object.keys(SUB) as (keyof typeof SUB)[]).map((k) => (
            <div key={k} className="flex flex-col text-sm">
              <dt className="text-ink-2">{SUB[k]}</dt>
              <dd className="order-first text-lg">
                <Stars value={scores[k]} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="mt-2 divide-y divide-line-2">
        {reviews.map((r) => (
          <li key={r.id} className="py-4 last:pb-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
              <b className="text-base font-medium">{r.buyerName}</b>
              <Stars value={r.rating} size={13} />
              <span className="ml-auto text-ink-2">{thDate(r.at)}</span>
              {!r.removedAt && <ReportButton what={{ target: "review", id: r.id, name: r.text || `รีวิวของ ${r.buyerName}` }} label={`รายงานรีวิวของ ${r.buyerName}`} className="-my-2 -mr-2" />}
            </div>
            <p className={cn("mt-1 max-w-[68ch] text-base", r.removedAt && "text-ink-2")}>{r.text}</p>
            {r.removedAt && <Removed what="review" className="mt-2" />}
          </li>
        ))}
      </ul>
      <LoadMore more={more} unit="รีวิว" />
    </Card>
  );
}

/** how this creator has worked so far; `person` names them first, for a page that is about something else */
export function WorkRecord({ c, person }: { c: CreatorProfile & { score?: number }; person?: boolean }) {
  const known = c.demo || c.completedOrders > 0;
  const none = person ? "ยังไม่มีงานที่ทำผ่าน Edity ดูผลงานและช่องจริงในโปรไฟล์ประกอบการตัดสินใจ" : "ยังไม่มีงานที่ทำผ่าน Edity ดูผลงานและช่องจริงประกอบการตัดสินใจ";
  return (
    <Card aria-label="การทำงานบน Edity">
      {person && (
        <div className="mb-3 flex items-center gap-3.5">
          <Face name={c.name} image={c.avatar} size={52} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-medium">{c.name}</p>
            <Facts className="text-sm text-ink-2">
              {`@${c.handle}`}
              {c.city || null}
            </Facts>
          </div>
        </div>
      )}
      {c.score !== undefined && (
        <div className="mb-2">
          <p className="text-sm text-ink-2">
            Edity Score <b className="tnum ml-1 text-2xl font-semibold text-ink">{c.score}</b>/100
          </p>
          <p className="text-sm text-ink-2">คิดจากรีวิว การส่งตรงเวลา และจำนวนงานที่จบบน Edity</p>
        </div>
      )}
      {known ? (
        <dl className="divide-y divide-line-2">
          {c.responseHours > 0 && <Stat label="ตอบกลับใน" value={`ราว ${c.responseHours} ชม.`} />}
          <Stat label="ส่งงานตรงเวลา" value={`${c.onTimePct}%`} />
          <Stat label="งานที่เสร็จ" value={`${c.completedOrders} งาน`} />
          <Stat label="ลูกค้าจ้างซ้ำ" value={`${c.repeatClients} ราย`} />
        </dl>
      ) : (
        <p className="text-sm text-ink-2">{none}</p>
      )}
      {person && c.demo && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-2">
          <SampleTag /> ตัวเลขของโปรไฟล์ตัวอย่าง
        </p>
      )}
      {person && (
        <Link href={`/hire/creators/${c.handle}`} className="mt-1 inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
          ดูโปรไฟล์และผลงานทั้งหมด
        </Link>
      )}
    </Card>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return <Pair name={label}>{value}</Pair>;
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, Clock, RotateCcw, Star } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type {
  CreatorProfile,
  EmployerPlanId,
  EmployerPlanInfo,
  Order,
  PackageTier,
  Review,
  Service,
  ServiceCard,
} from "@/lib/api/types";
import { AD_RIGHTS_DAYS, FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Dash, SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { Field, Switch, areaClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { AdRightsPicker } from "@/components/deals/shared";
import { SampleCover } from "./SampleCover";
import { ServiceCardView } from "./ServiceCard";

type Data = {
  service: Service;
  /** the API adds the Edity score once there are enough finished orders */
  creator: CreatorProfile & { score?: number };
  reviews: Review[];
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
      <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">
        {error}
      </p>
    );
  if (!data) return <DetailSkeleton />;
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
  const { service: s, creator: c, reviews } = d;
  const router = useRouter();
  const user = useSession((st) => st.user);
  const [tier, setTier] = useState<PackageTier>(s.packages[0]?.tier ?? "basic");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    setBusy(true);
    setError(null);
    try {
      const r = await api<Order | { order: Order }>("/v1/market/orders", {
        body: { serviceId: s.id, tier, note: note.trim() || undefined, editableHandoff: handoff, sparkAdsDays: days },
      });
      router.push(`/orders/${"order" in r ? r.order.id : r.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const sub = reviews.length
    ? (["response", "service", "skill", "value"] as const).map(
        (k) =>
          [
            k,
            reviews.reduce((a, r) => a + r.scores[k], 0) / reviews.length,
          ] as const,
      )
    : [];
  const SUB = {
    response: "ตอบไว",
    service: "บริการ",
    skill: "ฝีมือ",
    value: "คุ้มราคา",
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-ink-2">
        <Link href="/hire" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          จ้างครีเอเตอร์
        </Link>{" "}
        / {MARKET_CATEGORIES[s.category]}
      </nav>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <h1 className="text-[1.7rem] font-bold leading-snug tracking-[-0.01em] md:text-[2.1rem]">
            {s.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px]">
            <Link
              href={`/hire/creators/${c.id}`}
              className="flex min-h-10 items-center gap-2 font-medium hover:underline"
            >
              <Initial name={c.name} image={c.avatar} size={30} /> {c.name}
            </Link>
            {c.verified && (
              <BadgeCheck
                size={16}
                className="text-sky-deep"
                aria-label="ยืนยันตัวตนแล้ว"
              />
            )}
            {c.demo && <SampleTag />}
            <span className="text-ink-2">{LEVEL_LABEL[c.level]}</span>
            <span className="text-ink-2">
              {s.reviewCount > 0 ? (
                <>
                  <Stars value={s.rating} /> ({s.reviewCount} รีวิว)
                </>
              ) : (
                "ยังไม่มีรีวิว"
              )}
            </span>
          </div>

          {(c.demo || s.cover) && (
            <div className={cn("mt-6 overflow-hidden rounded-[18px] bg-n-100", c.demo ? "aspect-[5/2]" : "aspect-[16/9]")}>
              {c.demo ? (
                <SampleCover
                  category={s.category}
                  line={`@${c.handle} · ครีเอเตอร์ตัวอย่าง`}
                  size={21}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={s.cover}
                  alt=""
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          )}

          {!c.demo && c.portfolio.length > 0 && (
            <div className="-mx-4 mt-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {c.portfolio.map((p, i) => (
                <figure key={p.id ?? i} className="w-[120px] shrink-0">
                  {p.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.thumb}
                      alt=""
                      className="aspect-[9/16] w-full rounded-[12px] object-cover ring-1 ring-ink/10"
                    />
                  ) : (
                    <span className="grid aspect-[9/16] w-full place-items-center rounded-[12px] bg-n-100 text-n-400 ring-1 ring-ink/10">
                      <PlatformIcon p={p.platform} size={24} />
                    </span>
                  )}
                  <figcaption className="mt-1 text-[12px] leading-snug text-ink-2">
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

          <section className="mt-10">
            <h2 className="text-lg font-semibold">รายละเอียดงาน</h2>
            <p className="mt-3 whitespace-pre-line text-[16px] leading-relaxed">
              {s.description}
            </p>
            <p className="mt-4 flex flex-wrap gap-3 text-[14px] text-ink-2">
              ลงที่
              {s.platforms.map((p) => (
                <span key={p} className="flex items-center gap-1">
                  <PlatformIcon p={p} size={14} /> {PLATFORMS[p]}
                </span>
              ))}
            </p>
          </section>

          {s.faq.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-semibold">คำถามที่พบบ่อย</h2>
              <dl className="mt-3 divide-y divide-line-2 border-y border-line-2">
                {s.faq.map((f) => (
                  <div key={f.q} className="py-3.5">
                    <dt className="font-medium">{f.q}</dt>
                    <dd className="mt-1 text-[15px] text-ink-2">{f.a}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section className="mt-10" aria-labelledby="rev-h">
            <h2 id="rev-h" className="text-lg font-semibold">
              รีวิวล่าสุด
            </h2>
            {sub.length > 0 && (
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                {sub.map(([k, v]) => (
                  <div key={k} className="text-[14px]">
                    <dt className="text-ink-2">{SUB[k]}</dt>
                    <dd>
                      <Stars value={v} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {reviews.length === 0 && <p className="mt-3 text-[14.5px] text-ink-2">ยังไม่มีรีวิว รีวิวมาจากนายจ้างที่จ้างผ่าน Edity และงานจบแล้วเท่านั้น</p>}
            <ul className="mt-5 space-y-5">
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

        {/* packages */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="overflow-hidden rounded-[18px] border border-line bg-white">
            <div
              role="tablist"
              aria-label="แพ็กเกจ"
              className="grid border-b border-line"
              style={{
                gridTemplateColumns: `repeat(${s.packages.length}, minmax(0, 1fr))`,
              }}
            >
              {s.packages.map((p) => (
                <button
                  key={p.tier}
                  role="tab"
                  type="button"
                  aria-selected={tier === p.tier}
                  onClick={() => setTier(p.tier)}
                  className={cn(
                    "border-b-2 px-2 py-3 text-[14px] font-medium transition-colors",
                    tier === p.tier
                      ? "border-ink text-ink"
                      : "border-transparent text-ink-2 hover:text-ink",
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <div className="p-5">
              <p className="tnum text-[1.8rem] font-bold leading-none">
                {baht(pkg.price)}
              </p>
              <p className="mt-2 text-[15px]">{pkg.description}</p>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-ink-2">
                <span className="flex items-center gap-1.5">
                  <Clock size={14} /> ส่งงานใน {pkg.days} วัน
                </span>
                <span className="flex items-center gap-1.5">
                  <RotateCcw size={14} /> แก้ได้ {pkg.revisions} ครั้ง
                </span>
              </p>
              <ul className="mt-4 space-y-1.5 text-[14px]">
                {pkg.deliverables.map((x) => (
                  <li key={x} className="flex gap-2">
                    <Dash /> {x}
                  </li>
                ))}
                <li className="flex gap-2 text-ink-2">
                  <Dash /> สิทธิ์นำคลิปไปยิงแอด: {pkg.usageRights}
                </li>
              </ul>

              {ownService ? (
                <p className="mt-5 rounded-[12px] bg-n-50 px-3.5 py-3 text-[14px] text-ink-2">
                  นี่คือบริการของคุณ
                </p>
              ) : (
                <>
                  <div className="mt-5 grid gap-5 border-t border-line-2 pt-5">
                    <AdRightsPicker
                      value={days}
                      onChange={setAdDays}
                      hint={days > included ? "นานกว่าที่แพ็กเกจนี้รวมไว้ คุยกับครีเอเตอร์ในแชตของออเดอร์ก่อนชำระเงิน" : undefined}
                    />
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
                  <dl className="mt-5 space-y-1 text-[14px]">
                    <div className="flex justify-between">
                      <dt className="text-ink-2">ราคาแพ็กเกจ</dt>
                      <dd className="tnum">{baht(pkg.price)}</dd>
                    </div>
                    {handoff && (
                      <div className="flex justify-between">
                        <dt className="text-ink-2">ไฟล์โปรเจกต์</dt>
                        <dd className="tnum">{baht(FEES.editableHandoffThb)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt className="text-ink-2">ค่าบริการ Safe Pay {feePct}%</dt>
                      <dd className="tnum">{baht(fee)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-line-2 pt-1.5 text-[16px] font-semibold">
                      <dt>รวมที่ต้องชำระ</dt>
                      <dd className="tnum">{baht(work + fee)}</dd>
                    </div>
                  </dl>
                  {user ? (
                    <Button
                      className="mt-4 w-full"
                      size="lg"
                      onClick={() => void order()}
                      disabled={busy}
                    >
                      {busy ? "กำลังสร้างออเดอร์…" : "จ้างแพ็กเกจนี้ ไปชำระเงิน"}
                    </Button>
                  ) : (
                    <Link
                      href={signInHref(`/hire/services/${s.id}`)}
                      className="mt-4 flex h-13 w-full items-center justify-center rounded-full bg-ink font-semibold text-white"
                    >
                      เข้าสู่ระบบเพื่อจ้าง
                    </Link>
                  )}
                  <Problem className="mt-3">{error}</Problem>
                  <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
                    ยังไม่ตัดเงินตอนนี้ หน้าถัดไปมีข้อตกลงของงานให้อ่านก่อนชำระเข้า Safe Pay ครีเอเตอร์ได้รับเงินเมื่อคุณยืนยันงาน
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 rounded-[18px] border border-line bg-white p-5 text-[14px]">
            <div className="flex items-center gap-3">
              <Initial name={c.name} image={c.avatar} size={44} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-ink-2">
                  @{c.handle}
                  {c.city ? ` · ${c.city}` : ""}
                </p>
              </div>
            </div>
            {c.score !== undefined && (
              <p className="mt-3 text-ink-2">
                <b className="tnum text-[17px] font-semibold text-ink">{c.score}</b>/100 Edity Score จากงานที่จบบน Edity
              </p>
            )}
            {c.demo || c.completedOrders > 0 ? (
              <dl className="mt-4 divide-y divide-line-2 border-y border-line-2">
                {c.responseHours > 0 && <Stat label="ตอบกลับใน" value={`~${c.responseHours} ชม.`} />}
                <Stat label="ส่งงานตรงเวลา" value={`${c.onTimePct}%`} />
                <Stat label="งานที่เสร็จ" value={`${c.completedOrders} งาน`} />
                <Stat label="ลูกค้าจ้างซ้ำ" value={`${c.repeatClients} ราย`} />
              </dl>
            ) : (
              <p className="mt-3 text-ink-2">ยังไม่มีงานที่ทำผ่าน Edity ดูผลงานและช่องจริงในโปรไฟล์ประกอบการตัดสินใจ</p>
            )}
            {c.demo && (
              <p className="mt-2 flex items-center gap-1.5 text-[12px] text-muted">
                <SampleTag /> ตัวเลขของโปรไฟล์ตัวอย่าง
              </p>
            )}
            <Link
              href={`/hire/creators/${c.handle}`}
              className="mt-2 inline-flex min-h-10 items-center font-medium text-sky-deep hover:underline"
            >
              ดูโปรไฟล์และผลงานทั้งหมด
            </Link>
          </div>
        </aside>
      </div>

      {(d.more.length > 0 || d.similar.length > 0) && (
        <section className="mt-16 border-t border-line-2 pt-10">
          <h2 className="text-xl font-semibold">
            {d.more.length ? `บริการอื่นของ ${c.name}` : "บริการใกล้เคียง"}
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(d.more.length ? d.more : d.similar).slice(0, 4).map((x) => (
              <ServiceCardView key={x.id} s={x} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-[14px]">
      <dt className="text-ink-2">{label}</dt>
      <dd className="tnum font-medium">{value}</dd>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, Search } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { EmployerPublic, JobPost, Paged, Proposal } from "@/lib/api/types";
import { DEAL_TYPES, EMPLOYER_KINDS, FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { hasBrief, readBrief } from "@/lib/market/brief";
import { JOB_GOAL, LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Facts } from "@/components/ui/Facts";
import { Dash, Mark } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { Problem } from "@/components/workspace/Modal";
import { FeatureJob, useFeatureAddon } from "@/components/deals/FeatureJob";
import { NeedProfile, ProposalForm } from "@/components/deals/ProposalForm";
import { adRights, BriefFacts, Confirm, Promoted, Rush, type RoomData } from "@/components/deals/shared";
import { Select } from "./HireBrowse";
import { Stars } from "./ServiceDetail";
import { followers, RowsSkeleton } from "./ServiceCard";

export { JobNew } from "@/components/deals/JobNew";

/** a product swap or commission-only post has no fee to show */
const NO_FEE = "ไม่มีค่าจ้างเป็นเงิน";
const budget = (j: Pick<JobPost, "budgetMin" | "budgetMax">) =>
  j.budgetMax <= 0 ? NO_FEE : j.budgetMin === j.budgetMax || j.budgetMin <= 0 ? baht(j.budgetMax) : `${baht(j.budgetMin)} – ${baht(j.budgetMax)}`;

/* ---------------- board ---------------- */
export function JobsBoard() {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [category, setCategory] = useState("");
  const [platform, setPlatform] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);
  const qs = new URLSearchParams();
  if (dq) qs.set("q", dq);
  if (category) qs.set("category", category);
  if (platform) qs.set("platform", platform);
  const { data, error } = useApi<Paged<JobPost>>(`/v1/market/jobs?${qs}`);

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-8 sm:px-6 md:pt-10 short:pt-5">
      <div className="flex flex-wrap items-end justify-between gap-5 short:flex-nowrap">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">งานจากแบรนด์</h1>
          <p className="mt-2 max-w-[60ch] text-ink-2">แบรนด์ลงประกาศ ครีเอเตอร์ยื่นข้อเสนอพร้อมราคา เฉพาะเจ้าของประกาศที่เห็นราคาที่คุณเสนอ</p>
        </div>
        <ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <label className="relative w-full sm:w-72">
          <span className="sr-only">ค้นหางาน</span>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหา เช่น เซรั่ม, ร้านอาหาร"
            className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-base outline-none placeholder:text-muted focus:border-sky-deep"
          />
        </label>
        <div className="w-44">
          <Select label="หมวดสินค้า" value={category} onChange={setCategory} options={[["", "ทุกหมวด"], ...(Object.entries(MARKET_CATEGORIES) as [string, string][])]} />
        </div>
        <div className="w-40">
          <Select label="ช่องทางที่ลง" value={platform} onChange={setPlatform} options={[["", "ทุกช่องทาง"], ...(Object.entries(PLATFORMS) as [string, string][])]} />
        </div>
      </div>

      {error ? (
        <p className="mt-6 text-ink-2">{error}</p>
      ) : !data ? (
        <div className="mt-6">
          <RowsSkeleton rows={4} />
        </div>
      ) : data.items.length === 0 ? (
        <div className="mt-6 border-y border-line-2 py-10">
          <p className="text-lg font-semibold">ยังไม่มีประกาศที่ตรงเงื่อนไข</p>
          <p className="mt-1 text-ink-2">ลองเลือกทุกหมวดหรือทุกช่องทาง ประกาศใหม่จะขึ้นที่หน้านี้</p>
          {(q || category || platform) && (
            <Button
              variant="line"
              className="mt-4"
              onClick={() => {
                setQ("");
                setCategory("");
                setPlatform("");
              }}
            >
              ล้างตัวกรอง
            </Button>
          )}
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-line-2 border-y border-line-2">
          {data.items.map((j) => (
            <li key={j.id} className="relative -mx-3 rounded-xl px-3 py-5 transition-colors hover:bg-desk-2">
              <div className="grid grid-cols-1 gap-x-10 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold leading-snug">
                    <Link href={`/jobs/${j.id}`} className="after:absolute after:inset-0 after:rounded-xl">
                      {j.title}
                    </Link>
                  </h2>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-2">
                    <span className="font-medium text-ink">{j.brandName}</span>
                    <span>{MARKET_CATEGORIES[j.category]}</span>
                    {j.goal && j.goal !== "organic" && <span>{JOB_GOAL[j.goal].label}</span>}
                    {j.featured && <Promoted />}
                    <Rush job={j} />
                  </p>
                  <p className="mt-2 line-clamp-2 max-w-[68ch] text-ink-2">{j.body}</p>
                </div>
                <div className="tnum flex flex-wrap items-baseline gap-x-4 sm:block sm:text-right">
                  <p className={cn("font-semibold", j.budgetMax > 0 ? "text-lg" : "text-sm")}>{budget(j)}</p>
                  <p className="text-sm text-ink-2">ส่งงาน {thDate(j.due)}</p>
                  <p className="text-sm text-ink-2">{j.status === "closed" ? <span className="font-medium text-ink">ปิดรับแล้ว</span> : j.proposalCount > 0 ? `${j.proposalCount} ข้อเสนอ` : "ยังไม่มีคนยื่น"}</p>
                </div>
              </div>
              <p className="tnum mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
                <span className="flex items-center gap-1.5">
                  {j.platforms.map((p) => (
                    <PlatformIcon key={p} p={p} size={15} />
                  ))}
                </span>
                {j.followerMin > 0 && <span>ผู้ติดตาม {count(j.followerMin)} ขึ้นไป</span>}
                {j.creatorsWanted > 1 && <span>รับ {j.creatorsWanted} คน</span>}
                {j.sendsProduct && <span>ส่งสินค้าให้</span>}
                {!!j.sparkAdsDays && <span>{adRights(j.sparkAdsDays)}</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- detail ---------------- */
type JobData = { job: JobPost; isOwner: boolean; proposals: Proposal[]; employer?: EmployerPublic };

/** where a link goes, short enough to read: "tiktok.com/@shop/video/…" */
function shortLink(url: string) {
  try {
    const u = new URL(url);
    const rest = u.pathname.replace(/\/$/, "");
    return `${u.hostname.replace(/^www\./, "")}${rest.length > 28 ? `${rest.slice(0, 28)}…` : rest}`;
  } catch {
    return url;
  }
}
const safeLink = (url: string | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

export function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const user = useSession((s) => s.user);
  const { data, error, reload } = useApi<JobData>(`/v1/market/jobs/${id}`, [user?.id]);
  const addon = useFeatureAddon(!!data?.isOwner);
  // offers come from a creator profile employers can open, so it has to be published first
  const canOffer = useSession((s) => s.creator)?.status === "published";
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  if (error && !data) return <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">{error}</p>;
  if (!data) return <DetailSkeleton />;
  const { job: j, isOwner, proposals, employer } = data;
  const reference = safeLink(j.referenceUrl);
  const mine = proposals.find((p) => user?.creatorId && p.creatorId === user.creatorId);

  const accept = async (pid: string) => {
    setBusy(pid);
    setErr(null);
    try {
      const r = await api<RoomData>(`/v1/market/jobs/${j.id}/proposals/${pid}/accept`, { method: "POST" });
      router.push(`/orders/${r.order.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };
  const close = async () => {
    setBusy("close");
    setErr(null);
    try {
      await api(`/v1/market/jobs/${j.id}/close`, { method: "POST" });
      setClosing(false);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-8 sm:px-6 md:pt-10 short:pt-5">
      <nav aria-label="ตำแหน่ง" className="text-sm text-ink-2">
        <Link href="/jobs" className="inline-flex min-h-8 items-center hover:text-ink hover:underline pointer-coarse:min-h-11">
          งานจากแบรนด์
        </Link>{" "}
        / {MARKET_CATEGORIES[j.category]}
      </nav>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <article className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
            {j.brandName} {j.featured && <Promoted />} <Rush job={j} />
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-snug md:text-3xl">{j.title}</h1>
          {/* a campaign writes its post from the same brief, so showing both would say everything twice */}
          {!(j.campaignId && hasBrief(readBrief(j.smartBrief))) && <p className="mt-4 whitespace-pre-line break-words text-base leading-relaxed">{j.body}</p>}
          <BriefFacts details={j.smartBrief} evergreen={j.evergreen} threeHooks={j.threeHooks} className="mt-6" />
          <h2 className="mt-8 text-base font-semibold">สิ่งที่ต้องส่ง</h2>
          <ul className="mt-2 space-y-1.5 text-base">
            {j.deliverables.map((d) => (
              <li key={d} className="flex gap-2">
                <Dash /> {d}
              </li>
            ))}
          </ul>
          {j.agreementText && (
            <details className="mt-6">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold">ข้อตกลงเพิ่มเติมจากแบรนด์</summary>
              <p className="mt-1 whitespace-pre-line break-words rounded-xl border border-line px-4 py-3 text-sm leading-relaxed">{j.agreementText}</p>
            </details>
          )}
          {reference && (
            <>
              <h2 className="mt-8 text-base font-semibold">คลิปตัวอย่างแนวที่อยากได้</h2>
              <p className="mt-2 text-base">
                <a href={reference} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-sky-deep underline underline-offset-4">
                  {shortLink(reference)}
                </a>{" "}
                <span className="text-sm text-ink-2">เปิดในแท็บใหม่</span>
              </p>
            </>
          )}

          {employer && <EmployerBlock e={employer} isOwner={isOwner} />}

          {isOwner && (
            <section className="mt-10 border-t border-line-2 pt-8" aria-labelledby="pp-h">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="pp-h" className="text-lg font-semibold">
                  ข้อเสนอ <span className="font-normal text-muted">{proposals.length}</span>
                </h2>
                {j.status === "open" && (
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setErr(null);
                      setClosing(true);
                    }}
                  >
                    ปิดรับข้อเสนอ
                  </Button>
                )}
              </div>
              <div className="mt-3">
                <FeatureJob job={j} addon={addon} onDone={reload} />
              </div>
              {!closing && <Problem className="mt-3">{err}</Problem>}
              {closing && (
                <Confirm title="ปิดรับข้อเสนอ" yes="ปิดรับข้อเสนอ" danger busy={busy === "close"} error={err} onYes={() => void close()} onClose={() => setClosing(false)}>
                  ครีเอเตอร์จะยื่นเพิ่มไม่ได้ และเปิดกลับมาใหม่ไม่ได้ ข้อเสนอที่ได้มาแล้วยังเลือกรับได้
                </Confirm>
              )}
              {proposals.length === 0 ? (
                <p className="mt-3 text-sm text-ink-2">
                  {j.status === "open"
                    ? "ยังไม่มีข้อเสนอ ครีเอเตอร์จะเห็นประกาศนี้ในหน้างานจากแบรนด์"
                    : "ประกาศนี้ปิดรับไปโดยไม่มีข้อเสนอ ถ้ายังอยากหาครีเอเตอร์ ให้ลงประกาศใหม่"}
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-line-2 border-y border-line-2">
                  {proposals.map((p) => (
                    <li key={p.id} className="py-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <Link href={`/hire/creators/${p.creatorId}`} className="flex items-center gap-3 hover:underline">
                          <Initial name={p.creator?.name ?? "?"} size={40} />
                          <span>
                            <span className="flex items-center gap-1.5 font-semibold">
                              {p.creator?.name}
                              {p.creator?.verified && <BadgeCheck size={15} className="text-sky-deep" />}
                            </span>
                            <span className="text-sm text-ink-2">
                              {p.creator && LEVEL_LABEL[p.creator.level]}
                              {p.creator && followers(p.creator) > 0 && <span className="ml-3">ผู้ติดตาม {count(followers(p.creator))}</span>}
                              <span className="inline-block w-3" />
                              {p.creator && p.creator.reviewCount > 0 ? <Stars value={p.creator.rating} size={12} /> : "ยังไม่มีรีวิว"}
                            </span>
                          </span>
                        </Link>
                        <p className="text-right">
                          <span className="tnum block text-lg font-bold">{baht(p.price)}</span>
                          <span className="text-sm text-ink-2">ส่งใน {p.days} วัน</span>
                        </p>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-base leading-relaxed">{p.message}</p>
                      <div className="mt-4 flex items-center gap-3">
                        {p.status === "accepted" ? (
                          <span className="flex items-center gap-1.5 text-sm font-medium">
                            <Mark kind="tick" className="text-good" /> รับข้อเสนอนี้แล้ว
                          </span>
                        ) : (
                          <Button size="sm" onClick={() => void accept(p.id)} disabled={!!busy}>
                            {busy === p.id ? "กำลังสร้างออเดอร์…" : p.price > 0 ? "รับข้อเสนอ ไปหน้าชำระเงิน" : "รับข้อเสนอ"}
                          </Button>
                        )}
                        <span className="text-sm text-muted">{thDate(p.createdAt)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </article>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start low:static">
          <div className="rounded-2xl border border-line bg-white p-5">
            <p className="text-sm text-ink-2">{j.creatorsWanted > 1 ? "งบประมาณต่อคน" : "งบประมาณ"}</p>
            <p className={cn("tnum font-bold", j.budgetMax > 0 ? "text-2xl" : "text-lg leading-snug")}>{budget(j)}</p>
            <dl className="mt-3 space-y-1.5 text-sm">
              {j.goal && <Row k="แบบของงาน" v={JOB_GOAL[j.goal].label} />}
              {j.dealType && DEAL_TYPES[j.dealType] && <Row k="ค่าตอบแทน" v={DEAL_TYPES[j.dealType]} />}
              <Row k="รับ" v={`${j.creatorsWanted || 1} คน`} />
              <Row k="สินค้า" v={j.sendsProduct ? "ร้านส่งสินค้าให้" : "ไม่ได้ส่งสินค้าให้"} />
              <Row k="สิทธิ์ยิงแอด" v={j.sparkAdsDays ? adRights(j.sparkAdsDays) : "ไม่รวม"} />
              {j.usageRights && <Row k="ใช้คลิปที่อื่น" v={j.usageRights} />}
              {j.editableHandoff && <Row k="ไฟล์โปรเจกต์" v={isOwner ? `ขอด้วย +${baht(FEES.editableHandoffThb)} ต่อคน` : `ส่งให้แบรนด์ด้วย ครีเอเตอร์ได้เพิ่ม ${baht(FEES.editableHandoffCreatorThb)}`} />}
              <Row k="ช่องทาง" v={j.platforms.map((p) => PLATFORMS[p]).join(", ")} />
              <Row k="ผู้ติดตามขั้นต่ำ" v={j.followerMin ? count(j.followerMin) : "ไม่กำหนด"} />
              <Row k="ส่งงานภายใน" v={thDate(j.due)} />
              <Row k="ข้อเสนอ" v={`${j.proposalCount} รายการ`} />
              <Row k="สถานะ" v={j.status === "open" ? "เปิดรับข้อเสนอ" : "ปิดรับแล้ว"} />
            </dl>
          </div>
          {!isOwner && j.status === "open" && (
            <div className="rounded-2xl border border-line bg-white p-5">
              {mine ? (
                <>
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Mark kind="tick" className="text-good" /> คุณยื่นข้อเสนอแล้ว
                  </p>
                  <p className="mt-1 text-sm text-ink-2">
                    เสนอ {baht(mine.price)} ส่งใน {mine.days} วัน {mine.status === "accepted" ? "แบรนด์รับข้อเสนอแล้ว ดูที่ออเดอร์ของคุณ" : "รอแบรนด์ตัดสินใจ"}
                  </p>
                </>
              ) : !user ? (
                <>
                  <p className="font-semibold">สนใจงานนี้?</p>
                  <ButtonLink href={signInHref(`/jobs/${j.id}`)} className="mt-3 w-full">
                    เข้าสู่ระบบเพื่อยื่นข้อเสนอ
                  </ButtonLink>
                </>
              ) : !canOffer ? (
                <NeedProfile />
              ) : (
                <ProposalForm job={j} onSent={reload} />
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-ink-2">{k}</dt>
      <dd className="min-w-0 break-words text-right">{v}</dd>
    </div>
  );
}

/** who is hiring, as creators see it: only what the employer made public */
function EmployerBlock({ e, isOwner }: { e: EmployerPublic; isOwner: boolean }) {
  const shop = safeLink(e.shopUrl);
  const site = safeLink(e.website);
  return (
    <section className="mt-10 border-t border-line-2 pt-8" aria-labelledby="emp-h">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="emp-h" className="text-lg font-semibold">
          นายจ้าง
        </h2>
        {isOwner && (
          <Link href="/employer/profile" className="text-sm font-medium text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink hover:decoration-ink">
            แก้ไขข้อมูลที่ครีเอเตอร์เห็น
          </Link>
        )}
      </div>
      <div className="mt-4 flex items-start gap-3.5">
        <Initial name={e.name} size={48} image={e.logo} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 text-base font-semibold leading-snug">
            {e.name}
            {e.verified && (
              <span className="inline-flex items-center gap-1 text-sm font-medium text-sky-deep">
                <BadgeCheck size={15} aria-hidden /> ยืนยันตัวตนแล้ว
              </span>
            )}
          </p>
          <Facts className="tnum mt-1 text-sm text-ink-2">
            {EMPLOYER_KINDS[e.kind]}
            {e.city}
            {`ลงประกาศแล้ว ${e.jobsPosted} งาน`}
            {e.hires > 0 ? `จ้างผ่าน Edity แล้ว ${e.hires} งาน` : "ยังไม่เคยจ้างผ่าน Edity"}
          </Facts>
        </div>
      </div>
      {e.about && <p className="mt-4 max-w-[62ch] whitespace-pre-line text-base leading-relaxed">{e.about}</p>}
      {(shop || site) && (
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {shop && (
            <a href={shop} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-sky-deep underline underline-offset-4">
              ร้าน: {shortLink(shop)}
            </a>
          )}
          {site && (
            <a href={site} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-sky-deep underline underline-offset-4">
              เว็บไซต์: {shortLink(site)}
            </a>
          )}
        </p>
      )}
    </section>
  );
}

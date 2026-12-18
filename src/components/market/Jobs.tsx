"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { EmployerPublic, JobPost, Proposal } from "@/lib/api/types";
import { DEAL_TYPES, EMPLOYER_KINDS, FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { hasBrief, readBrief } from "@/lib/market/brief";
import { JOB_GOAL, LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Pair, Tag } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { Dash, Mark } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { chipClass } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { SaveBar } from "@/components/ui/SaveBar";
import { Empty, inputClass } from "@/components/workspace/form";
import { Confirm, Problem } from "@/components/workspace/Modal";
import { FeatureJob, useFeatureAddon } from "@/components/deals/FeatureJob";
import { NeedProfile, ProposalForm } from "@/components/deals/ProposalForm";
import { adRights, BriefFacts, Promoted, Rush, type RoomData } from "@/components/deals/shared";
import { Removed } from "@/components/safety/Removed";
import { SafetyMenu } from "@/components/safety/SafetyMenu";
import { Face, listCard, listRow, Verified } from "./Cover";
import { Select } from "./HireBrowse";
import { Stars } from "./ServiceDetail";
import { followers } from "./ServiceCard";
import { Crumb, LEAD, NotHere, PHONE_BAR, REST, SIDE, SPLIT, SplitSkeleton } from "./Shape";
import { RowsSkeleton } from "@/components/ui/Skeleton";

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
  const { data, error, loading, reload, more } = usePages<JobPost>(`/v1/market/jobs?${qs}`);

  const clear = () => {
    setQ("");
    setCategory("");
    setPlatform("");
  };

  return (
    <Page>
      <PageHead
        title="งานจากแบรนด์"
        sub="แบรนด์ลงประกาศ ครีเอเตอร์ยื่นข้อเสนอพร้อมราคา เฉพาะเจ้าของประกาศที่เห็นราคาที่คุณเสนอ"
        action={
          <ButtonLink href="/employer/jobs/new" variant="line">
            ลงประกาศงาน
          </ButtonLink>
        }
      />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 md:mt-6 sm:grid-cols-[minmax(0,22rem)_auto]">
        <label className="relative block">
          <span className="sr-only">ค้นหางาน</span>
          <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหา เช่น เซรั่ม, ร้านอาหาร" className={cn(inputClass, "!rounded-full !pl-11 text-ellipsis")} />
        </label>
        <span className="flex items-center">
          <Select small label="ช่องทางที่ลง" value={platform} onChange={setPlatform} options={[["", "ทุกช่องทาง"], ...(Object.entries(PLATFORMS) as [string, string][])]} />
        </span>
      </div>
      <div role="group" aria-label="หมวดสินค้า" className="no-scrollbar -mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4 py-1.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
        {[["", "ทุกหมวด"], ...(Object.entries(MARKET_CATEGORIES) as [string, string][])].map(([k, name]) => (
          <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory(k)} className={chipClass(category === k, "shrink-0")}>
            {name.split("/")[0]}
          </button>
        ))}
      </div>

      <div className="mt-3">
        {error ? (
          <Empty
            icon="megaphone"
            title="โหลดประกาศไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !data ? (
          <RowsSkeleton rows={4} />
        ) : data.items.length === 0 ? (
          <Empty
            icon="megaphone"
            title="ยังไม่มีประกาศที่ตรงเงื่อนไข"
            action={
              (q || category || platform) && (
                <Button variant="line" onClick={clear}>
                  ล้างตัวกรอง
                </Button>
              )
            }
          >
            ลองเลือกทุกหมวดหรือทุกช่องทาง ประกาศใหม่จะขึ้นที่หน้านี้
          </Empty>
        ) : (
          <>
            <p role="status" className="tnum mb-2 text-sm text-n-700">
              {data.total.toLocaleString("th-TH")} ประกาศ
            </p>
            <ul className={cn(listCard, "transition-opacity", loading && "opacity-60")}>
              {data.items.map((j) => (
                <JobRow key={j.id} j={j} />
              ))}
            </ul>
            <LoadMore more={more} unit="ประกาศ" />
          </>
        )}
      </div>
    </Page>
  );
}

/** one post: who it is for at the left, what it pays at the right, where a creator looks first */
function JobRow({ j }: { j: JobPost }) {
  return (
    <li className={cn(listRow, "grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 py-5 @2xl:grid-cols-[auto_minmax(0,1fr)_auto] @2xl:gap-x-5")}>
      <Face name={j.brandName} size={48} />
      <div className="min-w-0">
        <h2 className="text-lg font-medium">
          <Link href={`/jobs/${j.id}`} className="after:absolute after:inset-0 after:rounded-2xl">
            {j.title}
          </Link>
        </h2>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-2">
          <span className="text-ink">{j.brandName}</span>
          <span>{MARKET_CATEGORIES[j.category]}</span>
          {j.goal && j.goal !== "organic" && <span>{JOB_GOAL[j.goal].label}</span>}
          {j.featured && <Promoted />}
          <Rush job={j} />
        </p>
      </div>
      <div className="col-span-2 min-w-0 @2xl:col-span-1 @2xl:col-start-2">
        <p className="line-clamp-2 max-w-[68ch] text-base text-n-700">{j.body}</p>
        <p className="tnum mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
          <span className="flex items-center gap-1.5">
            {j.platforms.map((p) => (
              <PlatformIcon key={p} p={p} size={16} />
            ))}
          </span>
          {j.followerMin > 0 && <span>ผู้ติดตาม {count(j.followerMin)} ขึ้นไป</span>}
          {j.creatorsWanted > 1 && <span>รับ {j.creatorsWanted} คน</span>}
          {j.sendsProduct && <span>ส่งสินค้าให้</span>}
          {!!j.sparkAdsDays && <span>{adRights(j.sparkAdsDays)}</span>}
        </p>
      </div>
      <div className="tnum col-span-2 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 @2xl:col-span-1 @2xl:col-start-3 @2xl:row-span-2 @2xl:row-start-1 @2xl:block @2xl:text-right">
        <p className={cn("font-semibold @max-2xl:w-full", j.budgetMax > 0 ? "text-2xl" : "text-base")}>{budget(j)}</p>
        <p className="text-sm text-ink-2 @2xl:mt-1">ส่งงาน {thDate(j.due)}</p>
        <p className="text-sm text-ink-2">{j.status === "closed" ? <span className="font-medium text-ink">ปิดรับแล้ว</span> : j.proposalCount > 0 ? `${j.proposalCount} ข้อเสนอ` : "ยังไม่มีคนยื่น"}</p>
      </div>
    </li>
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
  if (error && !data)
    return (
      <NotHere icon="megaphone" title="เปิดประกาศนี้ไม่ได้" action={<ButtonLink href="/jobs">ดูงานอื่น</ButtonLink>}>
        {error}
      </NotHere>
    );
  if (!data) return <SplitSkeleton title />;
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

  const open = j.status === "open" && !j.removedAt;
  const offering = !isOwner && open;
  const facts: [string, React.ReactNode][] = [
    ["สินค้า", j.sendsProduct ? "ร้านส่งสินค้าให้" : "ไม่ได้ส่งสินค้าให้"],
    ["สิทธิ์ยิงแอด", j.sparkAdsDays ? adRights(j.sparkAdsDays) : "ไม่รวม"],
    ...(j.usageRights ? [["ใช้คลิปที่อื่น", j.usageRights] as [string, string]] : []),
    ...(j.editableHandoff
      ? [["ไฟล์โปรเจกต์", isOwner ? `ขอด้วย +${baht(FEES.editableHandoffThb)} ต่อคน` : `ส่งให้แบรนด์ด้วย ครีเอเตอร์ได้เพิ่ม ${baht(FEES.editableHandoffCreatorThb)}`] as [string, string]]
      : []),
    ["ช่องทาง", j.platforms.map((p) => PLATFORMS[p]).join(", ")],
    ["ผู้ติดตามขั้นต่ำ", j.followerMin ? count(j.followerMin) : "ไม่กำหนด"],
  ];

  const brief = (
    <Card as="article" aria-labelledby="brief-h">
      <CardHead id="brief-h" title="รายละเอียดงาน" />
      {/* a campaign writes its post from the same brief, so showing both would say everything twice */}
      {!(j.campaignId && hasBrief(readBrief(j.smartBrief))) && <p className="mt-2 max-w-[68ch] whitespace-pre-line break-words text-base">{j.body}</p>}
      <h3 className="mt-5 text-base font-semibold">สิ่งที่ต้องส่ง</h3>
      <ul className="mt-1.5 space-y-1.5 text-base">
        {j.deliverables.map((d) => (
          <li key={d} className="flex gap-2.5">
            <Dash /> {d}
          </li>
        ))}
      </ul>
      <BriefFacts details={j.smartBrief} evergreen={j.evergreen} threeHooks={j.threeHooks} className="mt-5 border-t border-line-2" />
      <dl className={cn("mt-4 grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl bg-n-100 px-4 py-4", facts.length === 4 ? "@2xl:grid-cols-4" : "@2xl:grid-cols-3")}>
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-sm text-ink-2">{k}</dt>
            <dd className="tnum break-words text-base">{v}</dd>
          </div>
        ))}
      </dl>
      {j.agreementText && (
        <details className="mt-4">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-base font-medium">ข้อตกลงเพิ่มเติมจากแบรนด์</summary>
          <p className="mt-1 whitespace-pre-line break-words rounded-2xl bg-n-100 px-4 py-3 text-sm">{j.agreementText}</p>
        </details>
      )}
      {reference && (
        <>
          <h3 className="mt-5 text-base font-semibold">คลิปตัวอย่างแนวที่อยากได้</h3>
          <p className="text-base">
            <a href={reference} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center break-all text-sky-deep hover:text-ink hover:underline">
              {shortLink(reference)}
            </a>{" "}
            <span className="text-sm text-ink-2">เปิดในแท็บใหม่</span>
          </p>
        </>
      )}
    </Card>
  );

  const offers = isOwner && (
    <Card aria-labelledby="pp-h">
      <CardHead
        id="pp-h"
        title={
          <>
            ข้อเสนอ <span className="tnum font-normal text-ink-2">{proposals.length}</span>
          </>
        }
        action={
          open && (
            <Button
              variant="quiet"
              size="sm"
              className="-my-1"
              onClick={() => {
                setErr(null);
                setClosing(true);
              }}
            >
              ปิดรับข้อเสนอ
            </Button>
          )
        }
      />
      <div className="mt-2 empty:hidden">
        {!j.removedAt && <FeatureJob job={j} addon={addon} onDone={reload} />}
      </div>
      {!closing && <Problem className="mt-3">{err}</Problem>}
      {closing && (
        <Confirm title="ปิดรับข้อเสนอ" yes="ปิดรับข้อเสนอ" danger busy={busy === "close"} error={err} onYes={() => void close()} onClose={() => setClosing(false)}>
          ครีเอเตอร์จะยื่นเพิ่มไม่ได้ และเปิดกลับมาใหม่ไม่ได้ ข้อเสนอที่ได้มาแล้วยังเลือกรับได้
        </Confirm>
      )}
      {proposals.length === 0 ? (
        <Empty plain icon="clock" title={open ? "ยังไม่มีข้อเสนอ" : "ไม่มีข้อเสนอ"}>
          {j.removedAt ? "ครีเอเตอร์ไม่เห็นประกาศนี้แล้ว จึงยื่นข้อเสนอเข้ามาไม่ได้" : open ? "ครีเอเตอร์จะเห็นประกาศนี้ในหน้างานจากแบรนด์" : "ประกาศนี้ปิดรับไปโดยไม่มีข้อเสนอ ถ้ายังอยากหาครีเอเตอร์ ให้ลงประกาศใหม่"}
        </Empty>
      ) : (
        <ul className="mt-2 divide-y divide-line-2">
          {proposals.map((p) => (
            <li key={p.id} className="py-5 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <Link href={`/hire/creators/${p.creatorId}`} className="group flex items-center gap-3.5">
                  <Face name={p.creator?.name ?? "?"} size={48} />
                  <span>
                    <span className="flex items-center gap-1.5 text-base font-medium group-hover:underline">
                      {p.creator?.name}
                      {p.creator?.verified && <Verified />}
                    </span>
                    <Facts as="span" className="text-sm text-ink-2">
                      {p.creator && LEVEL_LABEL[p.creator.level]}
                      {p.creator && followers(p.creator) > 0 && `ผู้ติดตาม ${count(followers(p.creator))}`}
                      {p.creator && p.creator.reviewCount > 0 ? <Stars value={p.creator.rating} size={12} /> : "ยังไม่มีรีวิว"}
                    </Facts>
                  </span>
                </Link>
                <p className="sm:text-right">
                  <span className="tnum block text-2xl font-semibold">{baht(p.price)}</span>
                  <span className="text-sm text-ink-2">ส่งใน {p.days} วัน</span>
                </p>
              </div>
              <p className="mt-3 max-w-[68ch] whitespace-pre-line text-base">{p.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {p.status === "accepted" ? (
                  <Tag tone="good">
                    <Mark kind="tick" className="size-3.5" /> รับข้อเสนอนี้แล้ว
                  </Tag>
                ) : j.removedAt ? null : (
                  <Button variant={proposals.length === 1 ? "ink" : "line"} onClick={() => void accept(p.id)} busy={busy === p.id} disabled={!!busy}>
                    {p.price > 0 ? "รับข้อเสนอ ไปหน้าชำระเงิน" : "รับข้อเสนอ"}
                  </Button>
                )}
                <span className="text-sm text-ink-2">{thDate(p.createdAt)}</span>
                <SafetyMenu
                  className="ml-auto"
                  report={{ target: "user", id: p.creatorId, name: p.creator?.name ?? "ครีเอเตอร์คนนี้" }}
                  reportLabel="รายงานครีเอเตอร์คนนี้"
                  person={{ id: p.creatorId, name: p.creator?.name ?? "ครีเอเตอร์คนนี้" }}
                  onBlocked={reload}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <Page>
      <Crumb href="/jobs" up="งานจากแบรนด์">
        {MARKET_CATEGORIES[j.category]}
      </Crumb>
      <PageHead
        className="!flex-nowrap !items-start"
        title={j.title}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            {j.brandName} {j.featured && <Promoted />} <Rush job={j} />
          </span>
        }
        action={
          !isOwner && (
            <SafetyMenu
              report={{ target: "job", id: j.id, name: j.title }}
              reportLabel="รายงานประกาศนี้"
              person={{ id: j.ownerId, name: j.brandName }}
              onBlocked={() => router.push("/jobs")}
            />
          )
        }
      />

      {j.removedAt && <Removed what="job" className="mt-4" />}

      <div className={SPLIT}>
        {/* a creator reads the work first; whoever posted it came back for the offers */}
        <div className={LEAD}>{offers || brief}</div>

        <aside className={cn(SIDE, "max-lg:contents lg:grid lg:grid-cols-[minmax(0,1fr)] lg:content-start lg:gap-5 lg:self-stretch")}>
          <Card as="div" tone="sky" className={cn(!isOwner && "max-lg:order-first", !offering && "lg:sticky lg:top-28 low:static")}>
            <p className="text-sm text-n-700">{j.creatorsWanted > 1 ? "งบประมาณต่อคน" : "งบประมาณ"}</p>
            <p className={cn("tnum font-semibold", j.budgetMax > 0 ? "text-3xl" : "text-lg")}>{budget(j)}</p>
            <dl className="mt-2 divide-y divide-line">
              {j.goal && <Pair name="แบบของงาน">{JOB_GOAL[j.goal].label}</Pair>}
              {j.dealType && DEAL_TYPES[j.dealType] && <Pair name="ค่าตอบแทน">{DEAL_TYPES[j.dealType]}</Pair>}
              <Pair name="รับ">{j.creatorsWanted || 1} คน</Pair>
              <Pair name="ส่งงานภายใน">{thDate(j.due)}</Pair>
              <Pair name="ข้อเสนอ">{j.proposalCount} รายการ</Pair>
              <Pair name="สถานะ">{j.removedAt ? "ทีม Edity นำออกแล้ว" : open ? "เปิดรับข้อเสนอ" : "ปิดรับแล้ว"}</Pair>
            </dl>
          </Card>
          {offering && (
            <Card as="div" id="offer" className="scroll-mt-28 lg:sticky lg:top-28 low:static">
              {mine ? (
                <>
                  <p className="flex items-center gap-2 text-lg font-semibold">
                    <Mark kind="tick" className="text-good" /> คุณยื่นข้อเสนอแล้ว
                  </p>
                  <p className="mt-1 text-base text-ink-2">
                    เสนอ {baht(mine.price)} ส่งใน {mine.days} วัน {mine.status === "accepted" ? "แบรนด์รับข้อเสนอแล้ว ดูที่ออเดอร์ของคุณ" : "รอแบรนด์ตัดสินใจ"}
                  </p>
                </>
              ) : !user ? (
                <>
                  <p className="text-xl font-semibold">สนใจงานนี้?</p>
                  <ButtonLink href={signInHref(`/jobs/${j.id}`)} size="lg" className="mt-3 w-full">
                    เข้าสู่ระบบเพื่อยื่นข้อเสนอ
                  </ButtonLink>
                </>
              ) : !canOffer ? (
                <NeedProfile />
              ) : (
                <ProposalForm job={j} onSent={reload} />
              )}
            </Card>
          )}
        </aside>

        <div className={REST}>
          {offers && brief}
          {employer && <EmployerBlock e={employer} isOwner={isOwner} />}
        </div>
      </div>

      {offering && !mine && (
        <SaveBar className={PHONE_BAR}>
          <span className={cn("tnum min-w-0 font-semibold leading-tight", j.budgetMax > 0 ? "text-lg" : "text-sm")}>{budget(j)}</span>
          <ButtonLink href="#offer" className="ml-auto shrink-0">
            ยื่นข้อเสนอ
          </ButtonLink>
        </SaveBar>
      )}
    </Page>
  );
}

/** who is hiring, as creators see it: only what the employer made public */
function EmployerBlock({ e, isOwner }: { e: EmployerPublic; isOwner: boolean }) {
  const shop = safeLink(e.shopUrl);
  const site = safeLink(e.website);
  const link = "inline-flex min-h-11 items-center break-all text-sky-deep hover:text-ink hover:underline";
  return (
    <Card aria-labelledby="emp-h">
      <CardHead
        id="emp-h"
        title="นายจ้าง"
        action={
          isOwner && (
            <Link href="/employer/profile" className="-my-2 inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
              แก้ไขข้อมูลที่ครีเอเตอร์เห็น
            </Link>
          )
        }
      />
      <div className="mt-3 flex items-center gap-3.5">
        <Face name={e.name} size={52} image={e.logo} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-1.5 text-lg font-medium">
            {e.name}
            {e.verified && <Verified size={17} />}
          </p>
          <Facts className="tnum text-sm text-ink-2">
            {EMPLOYER_KINDS[e.kind]}
            {e.city || null}
            {e.verified && "ยืนยันตัวตนแล้ว"}
            {`ลงประกาศแล้ว ${e.jobsPosted} งาน`}
            {e.hires > 0 ? `จ้างผ่าน Edity แล้ว ${e.hires} งาน` : "ยังไม่เคยจ้างผ่าน Edity"}
          </Facts>
        </div>
      </div>
      {e.about && <p className="mt-3 max-w-[66ch] whitespace-pre-line text-base">{e.about}</p>}
      {(shop || site) && (
        <p className="mt-1 flex flex-wrap gap-x-5 text-sm">
          {shop && (
            <a href={shop} target="_blank" rel="noopener noreferrer nofollow" className={link}>
              ร้าน: {shortLink(shop)}
            </a>
          )}
          {site && (
            <a href={site} target="_blank" rel="noopener noreferrer nofollow" className={link}>
              เว็บไซต์: {shortLink(site)}
            </a>
          )}
        </p>
      )}
    </Card>
  );
}

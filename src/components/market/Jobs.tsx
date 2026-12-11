"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, Search } from "lucide-react";
import { ApiError, api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { DealType, EmployerProfile, EmployerPublic, JobPost, MarketCategory, Order, Paged, Platform, Proposal } from "@/lib/api/types";
import { DEAL_TYPES, EMPLOYER_KINDS, FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { Chips, Field, Group, NumberInput, Switch, areaClass, inputClass } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Select } from "./HireBrowse";
import { Stars } from "./ServiceDetail";
import { followers } from "./ServiceCard";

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
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.4rem]">งานจากแบรนด์</h1>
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
            className="h-11 w-full rounded-full border border-line bg-white pl-10 pr-4 text-[15px] outline-none placeholder:text-muted focus:border-sky-deep"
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
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[120px] animate-pulse rounded-[16px] bg-n-100" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <p className="mt-8 rounded-[18px] border border-dashed border-line px-6 py-10 text-center text-ink-2">ยังไม่มีประกาศที่ตรงเงื่อนไข</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {data.items.map((j) => (
            <li key={j.id}>
              <Link href={`/jobs/${j.id}`} className="block rounded-[16px] border border-line bg-white p-5 transition-colors hover:border-n-400">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] text-ink-2">
                      {j.brandName} · {MARKET_CATEGORIES[j.category]}
                      {j.dealType && j.dealType !== "paid" && DEAL_TYPES[j.dealType] ? ` · ${DEAL_TYPES[j.dealType]}` : ""}
                    </p>
                    <h2 className="mt-0.5 text-[17px] font-semibold leading-snug">{j.title}</h2>
                  </div>
                  <p className={cn("tnum font-bold", j.budgetMax > 0 ? "text-[17px]" : "text-[14px]")}>{budget(j)}</p>
                </div>
                <p className="mt-2 line-clamp-2 text-[15px] text-ink-2">{j.body}</p>
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
                  <span className="flex items-center gap-1.5">
                    {j.platforms.map((p) => (
                      <PlatformIcon key={p} p={p} size={14} />
                    ))}
                  </span>
                  {j.followerMin > 0 && <span>ผู้ติดตาม {count(j.followerMin)}+</span>}
                  {j.creatorsWanted > 1 && <span>รับ {j.creatorsWanted} คน</span>}
                  {j.sendsProduct && <span>ส่งสินค้าให้</span>}
                  <span>ส่งงาน {thDate(j.due)}</span>
                  <span>{j.proposalCount} ข้อเสนอ</span>
                  {j.status === "closed" && <span className="font-medium text-ink">ปิดรับแล้ว</span>}
                </p>
              </Link>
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
  const { data, error, reload } = useApi<JobData>(`/v1/market/jobs/${id}`);
  const user = useSession((s) => s.user);
  // offers come from a creator profile employers can open, so it has to be published first
  const canOffer = useSession((s) => s.creator)?.status === "published";
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (error) return <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">{error}</p>;
  if (!data) return <DetailSkeleton />;
  const { job: j, isOwner, proposals, employer } = data;
  const reference = safeLink(j.referenceUrl);
  const mine = proposals.find((p) => user?.creatorId && p.creatorId === user.creatorId);

  const accept = async (pid: string) => {
    setBusy(pid);
    setErr(null);
    try {
      const r = await api<Order | { order: Order }>(`/v1/market/jobs/${j.id}/proposals/${pid}/accept`, { method: "POST" });
      router.push(`/orders/${"order" in r ? r.order.id : r.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };
  const close = async () => {
    setBusy("close");
    await api(`/v1/market/jobs/${j.id}/close`, { method: "POST" }).catch((e) => setErr((e as Error).message));
    setBusy(null);
    void reload();
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-ink-2">
        <Link href="/jobs" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          งานจากแบรนด์
        </Link>{" "}
        / {MARKET_CATEGORIES[j.category]}
      </nav>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <article className="min-w-0">
          <p className="text-[14px] text-ink-2">{j.brandName}</p>
          <h1 className="mt-1 text-[1.7rem] font-bold leading-snug md:text-[2.1rem]">{j.title}</h1>
          <p className="mt-4 whitespace-pre-line text-[16px] leading-relaxed">{j.body}</p>
          <h2 className="mt-8 text-[15px] font-semibold">สิ่งที่ต้องส่ง</h2>
          <ul className="mt-2 space-y-1.5 text-[15px]">
            {j.deliverables.map((d) => (
              <li key={d} className="flex gap-2">
                <Dash /> {d}
              </li>
            ))}
          </ul>
          {reference && (
            <>
              <h2 className="mt-8 text-[15px] font-semibold">คลิปตัวอย่างแนวที่อยากได้</h2>
              <p className="mt-2 text-[15px]">
                <a href={reference} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-sky-deep underline underline-offset-4">
                  {shortLink(reference)}
                </a>{" "}
                <span className="text-[13px] text-ink-2">เปิดในแท็บใหม่</span>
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
                  <Button variant="quiet" size="sm" onClick={() => void close()} disabled={busy === "close"}>
                    ปิดรับข้อเสนอ
                  </Button>
                )}
              </div>
              {err && <p className="mt-2 text-[14px] text-bad">{err}</p>}
              {proposals.length === 0 ? (
                <p className="mt-3 text-[14px] text-ink-2">
                  {j.status === "open"
                    ? "ยังไม่มีข้อเสนอ ครีเอเตอร์จะเห็นประกาศนี้ในหน้างานจากแบรนด์"
                    : "ประกาศนี้ปิดรับไปโดยไม่มีข้อเสนอ ถ้ายังอยากหาครีเอเตอร์ ให้ลงประกาศใหม่"}
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {proposals.map((p) => (
                    <li key={p.id} className="rounded-[16px] border border-line bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <Link href={`/hire/creators/${p.creatorId}`} className="flex items-center gap-3 hover:underline">
                          <Initial name={p.creator?.name ?? "?"} size={40} />
                          <span>
                            <span className="flex items-center gap-1.5 font-semibold">
                              {p.creator?.name}
                              {p.creator?.verified && <BadgeCheck size={15} className="text-sky-deep" />}
                            </span>
                            <span className="text-[13px] text-ink-2">
                              {p.creator && LEVEL_LABEL[p.creator.level]}
                              {p.creator && followers(p.creator) > 0 && <> · ผู้ติดตาม {count(followers(p.creator))}</>}
                              {" · "}
                              {p.creator && p.creator.reviewCount > 0 ? <Stars value={p.creator.rating} size={12} /> : "ยังไม่มีรีวิว"}
                            </span>
                          </span>
                        </Link>
                        <p className="text-right">
                          <span className="tnum block text-[18px] font-bold">{baht(p.price)}</span>
                          <span className="text-[13px] text-ink-2">ส่งใน {p.days} วัน</span>
                        </p>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed">{p.message}</p>
                      <div className="mt-4 flex items-center gap-3">
                        {p.status === "accepted" ? (
                          <span className="flex items-center gap-1.5 text-[14px] font-medium">
                            <Mark kind="tick" className="text-good" /> รับข้อเสนอนี้แล้ว
                          </span>
                        ) : (
                          <Button size="sm" onClick={() => void accept(p.id)} disabled={!!busy}>
                            {busy === p.id ? "กำลังสร้างออเดอร์…" : `รับข้อเสนอ ชำระผ่าน Safe Pay`}
                          </Button>
                        )}
                        <span className="text-[13px] text-muted">{thDate(p.createdAt)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </article>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[18px] border border-line bg-white p-5">
            <p className="text-[13px] text-ink-2">{j.creatorsWanted > 1 ? "งบประมาณต่อคน" : "งบประมาณ"}</p>
            <p className={cn("tnum font-bold", j.budgetMax > 0 ? "text-[1.6rem]" : "text-[1.15rem] leading-snug")}>{budget(j)}</p>
            <dl className="mt-3 space-y-1.5 text-[14px]">
              {j.dealType && DEAL_TYPES[j.dealType] && <Row k="ค่าตอบแทน" v={DEAL_TYPES[j.dealType]} />}
              <Row k="รับ" v={`${j.creatorsWanted || 1} คน`} />
              <Row k="สินค้า" v={j.sendsProduct ? "ร้านส่งสินค้าให้" : "ไม่ได้ส่งสินค้าให้"} />
              <Row k="สิทธิ์ใช้คลิป" v={j.usageRights || "ลงช่องครีเอเตอร์อย่างเดียว"} />
              <Row k="ช่องทาง" v={j.platforms.map((p) => PLATFORMS[p]).join(", ")} />
              <Row k="ผู้ติดตามขั้นต่ำ" v={j.followerMin ? count(j.followerMin) : "ไม่กำหนด"} />
              <Row k="ส่งงานภายใน" v={thDate(j.due)} />
              <Row k="ข้อเสนอ" v={`${j.proposalCount} รายการ`} />
              <Row k="สถานะ" v={j.status === "open" ? "เปิดรับข้อเสนอ" : "ปิดรับแล้ว"} />
            </dl>
          </div>
          {!isOwner && j.status === "open" && (
            <div className="rounded-[18px] border border-line bg-white p-5">
              {mine ? (
                <>
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Mark kind="tick" className="text-good" /> คุณยื่นข้อเสนอแล้ว
                  </p>
                  <p className="mt-1 text-[14px] text-ink-2">
                    {baht(mine.price)} · {mine.days} วัน · {mine.status === "accepted" ? "แบรนด์รับข้อเสนอแล้ว ดูที่ออเดอร์ของคุณ" : "รอแบรนด์ตัดสินใจ"}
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
                <ProposalForm job={j} onSent={() => void reload()} />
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
          <Link href="/employer/profile" className="text-[14px] font-medium text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink hover:decoration-ink">
            แก้ไขข้อมูลที่ครีเอเตอร์เห็น
          </Link>
        )}
      </div>
      <div className="mt-4 flex items-start gap-3.5">
        <Initial name={e.name} size={48} image={e.logo} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 text-[16px] font-semibold leading-snug">
            {e.name}
            {e.verified && (
              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-sky-deep">
                <BadgeCheck size={15} aria-hidden /> ยืนยันตัวตนแล้ว
              </span>
            )}
          </p>
          <p className="text-[14px] text-ink-2">
            {[EMPLOYER_KINDS[e.kind], e.city].filter(Boolean).join(" · ")}
          </p>
          <p className="tnum mt-1 text-[14px] text-ink-2">
            ลงประกาศแล้ว {e.jobsPosted} งาน · {e.hires > 0 ? `จ้างผ่าน Edity แล้ว ${e.hires} งาน` : "ยังไม่เคยจ้างผ่าน Edity"}
          </p>
        </div>
      </div>
      {e.about && <p className="mt-4 max-w-[62ch] whitespace-pre-line text-[15px] leading-relaxed">{e.about}</p>}
      {(shop || site) && (
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14.5px]">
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

/** shown instead of the offer form to an account without a published creator profile */
function NeedProfile() {
  return (
    <>
      <p className="font-semibold">เปิดโปรไฟล์ครีเอเตอร์ก่อน แล้วค่อยยื่นข้อเสนอ</p>
      <p className="mt-1 text-[14px] text-ink-2">นายจ้างจะเปิดดูช่องและผลงานของคุณก่อนตัดสินใจ</p>
      <ButtonLink href="/hub/profile" variant="line" className="mt-3 w-full">
        ไปที่โปรไฟล์ครีเอเตอร์
      </ButtonLink>
    </>
  );
}

function ProposalForm({ job, onSent }: { job: JobPost; onSent: () => void }) {
  const [message, setMessage] = useState("");
  const [price, setPrice] = useState(String(job.budgetMin || ""));
  const [days, setDays] = useState("5");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const p = Number(price) || 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api(`/v1/market/jobs/${job.id}/proposals`, { body: { message: message.trim(), price: p, days: Number(days) || 1 } });
      onSent();
    } catch (er) {
      // the server asks for a published creator profile (the session here can be a step behind)
      if (er instanceof ApiError && er.status === 403 && er.code === "profile") setNeedsProfile(true);
      else setErr((er as Error).message);
      setBusy(false);
    }
  };
  if (needsProfile) return <NeedProfile />;
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="font-semibold">ยื่นข้อเสนอ</p>
      <label className="block text-[13px] font-medium text-ink-2">
        แนะนำตัวและแผนงานสั้น ๆ
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          required
          placeholder="เคยรีวิวสินค้าคล้ายกัน ช่องของฉันคนดูเป็นใคร จะถ่ายแบบไหน"
          className="mt-1.5 w-full resize-none rounded-[12px] border border-line px-3 py-2 text-[14px] text-ink outline-none placeholder:text-muted focus:border-sky-deep"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-[13px] font-medium text-ink-2">
          ราคา (บาท)
          <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className="tnum mt-1.5 h-10 w-full rounded-[12px] border border-line px-3 text-[15px] text-ink outline-none focus:border-sky-deep" />
        </label>
        <label className="block text-[13px] font-medium text-ink-2">
          ส่งงานใน (วัน)
          <input value={days} onChange={(e) => setDays(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className="tnum mt-1.5 h-10 w-full rounded-[12px] border border-line px-3 text-[15px] text-ink outline-none focus:border-sky-deep" />
        </label>
      </div>
      {p > 0 && (
        <p className="text-[13px] text-ink-2">
          คุณจะได้รับ <b className="tnum text-ink">{baht(Math.round(p * (1 - FEES.creatorPct / 100)))}</b> หลังหักค่าบริการ {FEES.creatorPct}%
        </p>
      )}
      {err && <p className="text-[14px] text-bad">{err}</p>}
      <Button type="submit" className="w-full" disabled={busy || message.trim().length < 10 || p <= 0}>
        {busy ? "กำลังส่ง…" : "ส่งข้อเสนอ"}
      </Button>
    </form>
  );
}

/* ---------------- new ---------------- */
const DEAL_OPTIONS = Object.entries(DEAL_TYPES) as [DealType, string][];
const PLATFORM_OPTIONS = Object.entries(PLATFORMS) as [Platform, string][];
/** what the money fields mean for each way of paying */
const BUDGET_HINT: Record<DealType, string> = {
  paid: "ค่าจ้างต่อครีเอเตอร์ 1 คน ครีเอเตอร์จะเสนอราคาในช่วงนี้",
  affiliate: "ถ้าจ่ายเฉพาะค่าคอมมิชชันจากยอดขาย ใส่ 0 ได้ แล้วบอกอัตราไว้ในรายละเอียดงาน",
  barter: "ถ้าให้เฉพาะสินค้า ไม่มีค่าจ้างเป็นเงิน ใส่ 0 ได้",
  retainer: "ค่าจ้างต่อเดือน ต่อครีเอเตอร์ 1 คน",
};
type JobField = "brandName" | "title" | "body" | "platforms" | "budget" | "referenceUrl" | "due";
/** YYYY-MM-DD on the visitor's own calendar (toISOString would give the UTC day, a day behind before 07:00 in Thailand) */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function JobNew() {
  const user = useSession((s) => s.user);
  const ready = useSession((s) => s.ready);
  const router = useRouter();
  // an account that already has an employer profile posts under that name
  const profile = useApi<{ employer?: EmployerProfile }>(user ? "/v1/employer/profile" : null, [user?.id]);
  const employer = profile.data?.employer;
  const [today] = useState(() => localDay(new Date()));
  const [f, setF] = useState(() => ({
    brandName: "",
    title: "",
    body: "",
    category: "beauty" as MarketCategory,
    platforms: ["tiktok"] as Platform[],
    referenceUrl: "",
    dealType: "paid" as DealType,
    budgetMin: "1500",
    budgetMax: "3000",
    creatorsWanted: "1",
    followerMin: "",
    due: localDay(new Date(Date.now() + 14 * 864e5)),
    usageRights: "",
    sendsProduct: false,
    deliverables: "คลิปรีวิว 1 คลิป ยาว 30–60 วินาที\nปักตะกร้าสินค้า",
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bad, setBad] = useState<Partial<Record<JobField, string>>>({});
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const fix = (k: JobField) => bad[k] && setBad((b) => ({ ...b, [k]: undefined }));

  if (ready && !user)
    return (
      <Page narrow>
        <PageHead title="ลงประกาศงาน" sub="เข้าสู่ระบบก่อน แล้วกลับมาลงประกาศได้เลย" />
        <ButtonLink href={signInHref("/employer/jobs/new")} className="mt-6">
          เข้าสู่ระบบ
        </ButtonLink>
      </Page>
    );

  const pickDeal = (d: DealType) => {
    // a product swap has no fee and always means sending the product
    if (d === "barter") setF((x) => ({ ...x, dealType: d, budgetMin: "", budgetMax: "", sendsProduct: true }));
    else set("dealType", d);
    fix("budget");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const min = Number(f.budgetMin) || 0;
    const max = Number(f.budgetMax) || 0;
    let referenceUrl = f.referenceUrl.trim();
    if (referenceUrl && !/^https?:\/\//i.test(referenceUrl)) referenceUrl = `https://${referenceUrl}`;
    const b: typeof bad = {};
    if (!employer && f.brandName.trim().length < 2) b.brandName = "ใส่ชื่อร้านหรือแบรนด์ อย่างน้อย 2 ตัวอักษร";
    if (f.title.trim().length < 8) b.title = "หัวข้องานสั้นไป เขียนอย่างน้อย 8 ตัวอักษร ให้รู้ว่าหาครีเอเตอร์ทำอะไร";
    if (f.body.trim().length < 20) b.body = "เล่ารายละเอียดเพิ่มอีกนิด อย่างน้อย 20 ตัวอักษร";
    if (!f.platforms.length) b.platforms = "เลือกอย่างน้อย 1 ช่องทาง";
    if (referenceUrl && !/^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(referenceUrl)) b.referenceUrl = "ลิงก์นี้ใช้ไม่ได้ วางลิงก์คลิปทั้งลิงก์ หรือเว้นว่างไว้";
    if ((f.dealType === "paid" || f.dealType === "retainer") && max <= 0 && min <= 0) b.budget = "ใส่งบที่จ่ายได้ต่อครีเอเตอร์ 1 คน";
    else if (max > 0 && min > max) b.budget = "งบต่ำสุดมากกว่างบสูงสุด สลับตัวเลขให้ถูก";
    if (!f.due) b.due = "เลือกวันที่ต้องการให้ส่งงาน";
    else if (f.due < today) b.due = "วันส่งงานผ่านมาแล้ว เลือกวันใหม่";
    setBad(b);
    if (Object.values(b).some(Boolean)) {
      setErr("ยังลงประกาศไม่ได้ แก้ช่องที่มีข้อความสีแดงก่อน");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await api<JobPost | { job: JobPost }>("/v1/market/jobs", {
        body: {
          brandName: f.brandName.trim(),
          title: f.title.trim(),
          body: f.body.trim(),
          category: f.category,
          platforms: f.platforms,
          budgetMin: min,
          budgetMax: max || min,
          followerMin: Number(f.followerMin) || 0,
          due: f.due,
          deliverables: f.deliverables
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
          dealType: f.dealType,
          ...(referenceUrl ? { referenceUrl } : {}),
          creatorsWanted: Math.min(50, Math.max(1, Number(f.creatorsWanted) || 1)),
          usageRights: f.usageRights.trim(),
          sendsProduct: f.sendsProduct,
        },
      });
      router.push(`/jobs/${"job" in r ? r.job.id : r.id}`);
    } catch (er) {
      setErr((er as Error).message);
      setBusy(false);
    }
  };

  return (
    <Page narrow>
      <PageHead title="ลงประกาศงาน" sub="เล่างานครั้งเดียว ครีเอเตอร์ที่สนใจจะยื่นข้อเสนอพร้อมราคา มีแค่คุณที่เห็นราคาที่แต่ละคนเสนอ" />
      <form onSubmit={submit} noValidate className="mt-6">
        <Group title="งานนี้คืออะไร">
          {profile.loading && !profile.data ? (
            <div className="h-11 animate-pulse rounded-[12px] bg-n-100" aria-busy="true" aria-label="กำลังโหลดชื่อนายจ้าง" />
          ) : employer ? (
            <p className="flex flex-wrap items-center gap-x-3 text-[15px]">
              <span>
                ลงในชื่อ <b className="font-semibold">{employer.name}</b>
              </span>
              <Link href="/employer/profile" className="inline-flex min-h-10 items-center text-[14px] font-medium text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink hover:decoration-ink">
                แก้ไขข้อมูลนายจ้าง
              </Link>
            </p>
          ) : (
            <Field label="ชื่อร้านหรือแบรนด์" hint="ครีเอเตอร์เห็นชื่อนี้บนประกาศ ประกาศครั้งต่อไปจะใช้ชื่อเดียวกัน" error={bad.brandName}>
              <input
                value={f.brandName}
                onChange={(e) => {
                  set("brandName", e.target.value);
                  fix("brandName");
                }}
                maxLength={60}
                autoComplete="organization"
                aria-invalid={!!bad.brandName}
                className={inputClass}
              />
            </Field>
          )}
          <Field label="หัวข้องาน" error={bad.title}>
            <input
              value={f.title}
              onChange={(e) => {
                set("title", e.target.value);
                fix("title");
              }}
              maxLength={100}
              aria-invalid={!!bad.title}
              placeholder="เช่น หาครีเอเตอร์รีวิวเซรั่มวิตามินซี สายผิวแพ้ง่าย"
              className={inputClass}
            />
          </Field>
          <Field label="รายละเอียด" error={bad.body} count={`${f.body.length}/1500`}>
            <textarea
              value={f.body}
              onChange={(e) => {
                set("body", e.target.value.slice(0, 1500));
                fix("body");
              }}
              rows={5}
              aria-invalid={!!bad.body}
              placeholder="สินค้าคืออะไร จุดขายที่อยากให้พูด กลุ่มคนดูที่อยากได้ สิ่งที่ห้ามพูด"
              className={areaClass}
            />
          </Field>
          <Field label="หมวดสินค้า" className="max-w-[320px]">
            <Select value={f.category} onChange={(v) => set("category", v as MarketCategory)} options={Object.entries(MARKET_CATEGORIES) as [string, string][]} />
          </Field>
          <div>
            <p className="text-[14px] font-semibold">ให้ลงช่องทางไหน</p>
            <div className="mt-1.5">
              <Chips
                options={PLATFORM_OPTIONS}
                value={f.platforms}
                onChange={(v) => {
                  set("platforms", v);
                  fix("platforms");
                }}
                max={4}
                label="ช่องทางที่ให้ลง"
                render={(p, text) => (
                  <>
                    <PlatformIcon p={p} size={14} /> {text}
                  </>
                )}
              />
            </div>
            {bad.platforms && <p className="mt-1 text-[13px] text-bad">{bad.platforms}</p>}
          </div>
          <Field label="ลิงก์คลิปตัวอย่าง" optional hint="คลิปแนวที่อยากได้ ช่วยให้ครีเอเตอร์เข้าใจตรงกันเร็วขึ้น" error={bad.referenceUrl}>
            <input
              value={f.referenceUrl}
              onChange={(e) => {
                set("referenceUrl", e.target.value);
                fix("referenceUrl");
              }}
              maxLength={300}
              inputMode="url"
              aria-invalid={!!bad.referenceUrl}
              placeholder="วางลิงก์จาก TikTok, Instagram หรือ YouTube"
              className={inputClass}
            />
          </Field>
        </Group>

        <Group title="ค่าตอบแทนและเงื่อนไข">
          <div>
            <p className="text-[14px] font-semibold">รูปแบบค่าตอบแทน</p>
            <div className="mt-1.5">
              <Chips options={DEAL_OPTIONS} value={[f.dealType]} onChange={(v) => pickDeal(v[0] ?? f.dealType)} single label="รูปแบบค่าตอบแทน" />
            </div>
          </div>
          <div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="งบต่ำสุด">
                <NumberInput
                  value={f.budgetMin}
                  onChange={(v) => {
                    set("budgetMin", v);
                    fix("budget");
                  }}
                  suffix="บาท"
                  placeholder="0"
                />
              </Field>
              <Field label="งบสูงสุด">
                <NumberInput
                  value={f.budgetMax}
                  onChange={(v) => {
                    set("budgetMax", v);
                    fix("budget");
                  }}
                  suffix="บาท"
                  placeholder="0"
                />
              </Field>
            </div>
            <p className={cn("mt-1.5 text-[13px]", bad.budget ? "text-bad" : "text-ink-2")}>{bad.budget ?? BUDGET_HINT[f.dealType]}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="รับกี่คน">
              <NumberInput value={f.creatorsWanted} onChange={(v) => set("creatorsWanted", String(Math.min(50, Number(v) || 0) || ""))} suffix="คน" placeholder="1" />
            </Field>
            <Field label="ผู้ติดตามขั้นต่ำ" optional>
              <NumberInput value={f.followerMin} onChange={(v) => set("followerMin", v)} placeholder="ไม่กำหนด" />
            </Field>
            <Field label="ส่งงานภายใน" error={bad.due}>
              <input
                type="date"
                value={f.due}
                min={today}
                onChange={(e) => {
                  set("due", e.target.value);
                  fix("due");
                }}
                aria-invalid={!!bad.due}
                className={cn(inputClass, "tnum")}
              />
            </Field>
          </div>
          <Field label="สิทธิ์นำคลิปไปใช้ต่อ" optional hint="ถ้าจะนำคลิปไปยิงโฆษณาหรือลงช่องของร้าน บอกไว้ตรงนี้ ครีเอเตอร์จะคิดราคารวมให้ เว้นว่างหมายถึงลงช่องครีเอเตอร์อย่างเดียว">
            <input value={f.usageRights} onChange={(e) => set("usageRights", e.target.value)} maxLength={120} placeholder="เช่น ยิงแอด 30 วัน และลงเพจร้าน" className={inputClass} />
          </Field>
          <Switch
            checked={f.sendsProduct}
            onChange={(v) => set("sendsProduct", v)}
            label="ส่งสินค้าให้ครีเอเตอร์"
            sub={f.dealType === "barter" ? "งานแลกสินค้าต้องส่งสินค้าให้เสมอ" : "ปิดไว้ถ้าครีเอเตอร์ต้องมีสินค้าเองหรือมาถ่ายที่ร้าน"}
            disabled={f.dealType === "barter"}
          />
        </Group>

        <Group title="สิ่งที่ต้องส่ง" sub="บรรทัดละ 1 ข้อ ไม่เกิน 8 ข้อ ใช้เป็นรายการตรวจงานตอนครีเอเตอร์ส่งร่าง">
          <Field label="รายการที่ต้องส่ง">
            <textarea value={f.deliverables} onChange={(e) => set("deliverables", e.target.value)} rows={4} className={areaClass} />
          </Field>
        </Group>

        <div className="border-t border-line-2 pt-6">
          <p className="max-w-[62ch] text-[13.5px] text-ink-2">
            ลงประกาศไม่มีค่าใช้จ่าย มีค่าบริการ {FEES.buyerPct}% เมื่อรับข้อเสนอและชำระเงินเท่านั้น ตอนนี้การชำระเงินยังเป็นแบบจำลอง ไม่มีการตัดเงินจริง
          </p>
          {err && (
            <p role="alert" className="mt-3 text-[14px] text-bad">
              {err}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? "กำลังลงประกาศ" : "ลงประกาศ"}
            </Button>
            <ButtonLink href="/employer/jobs" variant="quiet">
              ยกเลิก
            </ButtonLink>
          </div>
        </div>
      </form>
    </Page>
  );
}

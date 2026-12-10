"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, Search } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { JobPost, MarketCategory, Order, Paged, Platform, Proposal } from "@/lib/api/types";
import { FEES, MARKET_CATEGORIES, PLATFORMS } from "@/lib/api/types";
import { LEVEL_LABEL } from "@/lib/market/labels";
import { baht, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { Select } from "./HireBrowse";
import { Stars } from "./ServiceDetail";
import { followers } from "./ServiceCard";

const budget = (j: Pick<JobPost, "budgetMin" | "budgetMax">) => (j.budgetMin === j.budgetMax ? baht(j.budgetMax) : `${baht(j.budgetMin)} – ${baht(j.budgetMax)}`);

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
        <ButtonLink href="/jobs/new">ลงประกาศงาน</ButtonLink>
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
          <Select value={category} onChange={setCategory} options={[["", "ทุกหมวด"], ...(Object.entries(MARKET_CATEGORIES) as [string, string][])]} />
        </div>
        <div className="w-40">
          <Select value={platform} onChange={setPlatform} options={[["", "ทุกช่องทาง"], ...(Object.entries(PLATFORMS) as [string, string][])]} />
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
                    </p>
                    <h2 className="mt-0.5 text-[17px] font-semibold leading-snug">{j.title}</h2>
                  </div>
                  <p className="tnum text-[17px] font-bold">{budget(j)}</p>
                </div>
                <p className="mt-2 line-clamp-2 text-[15px] text-ink-2">{j.body}</p>
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
                  <span className="flex items-center gap-1.5">
                    {j.platforms.map((p) => (
                      <PlatformIcon key={p} p={p} size={14} />
                    ))}
                  </span>
                  {j.followerMin > 0 && <span>ผู้ติดตาม {count(j.followerMin)}+</span>}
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
type JobData = { job: JobPost; isOwner: boolean; proposals: Proposal[] };

export function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, reload } = useApi<JobData>(`/v1/market/jobs/${id}`);
  const user = useSession((s) => s.user);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (error) return <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">{error}</p>;
  if (!data) return <DetailSkeleton />;
  const { job: j, isOwner, proposals } = data;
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
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-muted">
        <Link href="/jobs" className="hover:text-ink hover:underline">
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
                <p className="mt-3 text-[14px] text-ink-2">ยังไม่มีข้อเสนอ ครีเอเตอร์จะเห็นประกาศนี้ในหน้างานจากแบรนด์</p>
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
                          <Button size="sm" onClick={() => void accept(p.id)} disabled={!!busy || j.status !== "open"}>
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
            <p className="text-[13px] text-ink-2">งบประมาณ</p>
            <p className="tnum text-[1.6rem] font-bold">{budget(j)}</p>
            <dl className="mt-3 space-y-1.5 text-[14px]">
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
              ) : user.role !== "creator" ? (
                <p className="text-[14px] text-ink-2">บัญชีแบรนด์ยื่นข้อเสนอไม่ได้ เปลี่ยนเป็นครีเอเตอร์ได้ที่หน้าบัญชี</p>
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
      <dt className="text-ink-2">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}

function ProposalForm({ job, onSent }: { job: JobPost; onSent: () => void }) {
  const [message, setMessage] = useState("");
  const [price, setPrice] = useState(String(job.budgetMin || ""));
  const [days, setDays] = useState("5");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = Number(price) || 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api(`/v1/market/jobs/${job.id}/proposals`, { body: { message: message.trim(), price: p, days: Number(days) || 1 } });
      onSent();
    } catch (er) {
      setErr((er as Error).message);
      setBusy(false);
    }
  };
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
export function JobNew() {
  const user = useSession((s) => s.user);
  const ready = useSession((s) => s.ready);
  const router = useRouter();
  const [f, setF] = useState(() => ({
    brandName: "",
    title: "",
    body: "",
    category: "beauty" as MarketCategory,
    platforms: ["tiktok"] as Platform[],
    budgetMin: "1500",
    budgetMax: "3000",
    deliverables: "คลิปรีวิว 1 คลิป ยาว 30–60 วินาที\nปักตะกร้าสินค้า",
    followerMin: "0",
    due: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10),
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  if (ready && !user)
    return (
      <div className="mx-auto max-w-[640px] px-4 py-14 sm:px-6">
        <h1 className="text-[1.9rem] font-bold">ลงประกาศหาครีเอเตอร์</h1>
        <p className="mt-2 text-ink-2">เข้าสู่ระบบก่อน แล้วกลับมาลงประกาศได้เลย</p>
        <ButtonLink href={signInHref("/jobs/new")} className="mt-6">
          เข้าสู่ระบบ
        </ButtonLink>
      </div>
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<JobPost | { job: JobPost }>("/v1/market/jobs", {
        body: {
          ...f,
          budgetMin: Number(f.budgetMin) || 0,
          budgetMax: Number(f.budgetMax) || Number(f.budgetMin) || 0,
          followerMin: Number(f.followerMin) || 0,
          deliverables: f.deliverables.split("\n").map((x) => x.trim()).filter(Boolean),
        },
      });
      router.push(`/jobs/${"job" in r ? r.job.id : r.id}`);
    } catch (er) {
      setErr((er as Error).message);
      setBusy(false);
    }
  };

  const input = "mt-1.5 h-11 w-full rounded-[12px] border border-line bg-white px-3.5 text-[15px] font-normal text-ink outline-none focus:border-sky-deep";
  return (
    <div className="mx-auto max-w-[760px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <h1 className="text-[1.9rem] font-bold leading-tight md:text-[2.3rem]">ลงประกาศหาครีเอเตอร์</h1>
      <p className="mt-2 text-ink-2">ครีเอเตอร์ที่สนใจจะยื่นข้อเสนอพร้อมราคา คุณเลือกรับข้อเสนอที่ชอบแล้วชำระผ่าน Safe Pay</p>
      <form onSubmit={submit} className="mt-8 grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            ชื่อแบรนด์หรือร้าน
            <input required value={f.brandName} onChange={(e) => set("brandName", e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-medium">
            หมวด
            <div className="mt-1.5">
              <Select value={f.category} onChange={(v) => set("category", v as MarketCategory)} options={Object.entries(MARKET_CATEGORIES) as [string, string][]} />
            </div>
          </label>
        </div>
        <label className="block text-sm font-medium">
          หัวข้องาน
          <input required value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="เช่น หาครีเอเตอร์รีวิวเซรั่มวิตามินซี สายผิวแพ้ง่าย" className={input} />
        </label>
        <label className="block text-sm font-medium">
          รายละเอียด
          <textarea
            required
            value={f.body}
            onChange={(e) => set("body", e.target.value)}
            rows={5}
            placeholder="สินค้าคืออะไร จุดขายที่อยากให้พูด กลุ่มคนดูที่อยากได้ สิ่งที่ห้ามพูด"
            className="mt-1.5 w-full rounded-[12px] border border-line bg-white px-3.5 py-2.5 text-[15px] font-normal outline-none placeholder:text-muted focus:border-sky-deep"
          />
        </label>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">ลงช่องทางไหน</legend>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PLATFORMS) as Platform[]).map((p) => {
              const on = f.platforms.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("platforms", on ? f.platforms.filter((x) => x !== p) : [...f.platforms, p])}
                  className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px]", on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2 hover:text-ink")}
                >
                  <PlatformIcon p={p} size={13} /> {PLATFORMS[p]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-4">
          <label className="block text-sm font-medium">
            งบต่ำสุด
            <input value={f.budgetMin} onChange={(e) => set("budgetMin", e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className={cn(input, "tnum")} />
          </label>
          <label className="block text-sm font-medium">
            งบสูงสุด
            <input value={f.budgetMax} onChange={(e) => set("budgetMax", e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className={cn(input, "tnum")} />
          </label>
          <label className="block text-sm font-medium">
            ผู้ติดตามขั้นต่ำ
            <input value={f.followerMin} onChange={(e) => set("followerMin", e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className={cn(input, "tnum")} />
          </label>
          <label className="block text-sm font-medium">
            ส่งงานภายใน
            <input type="date" value={f.due} onChange={(e) => set("due", e.target.value)} className={input} />
          </label>
        </div>
        <label className="block text-sm font-medium">
          สิ่งที่ต้องส่ง (บรรทัดละข้อ)
          <textarea value={f.deliverables} onChange={(e) => set("deliverables", e.target.value)} rows={3} className="mt-1.5 w-full rounded-[12px] border border-line bg-white px-3.5 py-2.5 text-[15px] font-normal outline-none focus:border-sky-deep" />
        </label>
        {err && <p className="text-[14px] text-bad">{err}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={busy || !f.platforms.length}>
            {busy ? "กำลังลงประกาศ…" : "ลงประกาศ"}
          </Button>
          <p className="text-[13px] text-muted">ลงประกาศฟรี จ่ายค่าบริการ {FEES.buyerPct}% เมื่อรับข้อเสนอและชำระเงินเท่านั้น</p>
        </div>
      </form>
    </div>
  );
}

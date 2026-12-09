"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Paperclip, Send, Star } from "lucide-react";
import { api, API_URL, getToken } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorProfile, Order, OrderAction, OrderParty, OrderStatus } from "@/lib/api/types";
import { FEES } from "@/lib/api/types";
import { ACTION_LABEL, ORDER_PATH, ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate, timeLeft } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark } from "@/components/ui/Marks";
import { Note } from "@/components/ui/Note";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";

type RoomData = { order: Order; party: "buyer" | "creator" | null; actingAsDemoCreator: boolean; creator?: CreatorProfile; contact?: { handle: string; note: string } };

/** where an off-path status sits on the drawn path */
const STAGE: Partial<Record<OrderStatus, OrderStatus>> = { revision_requested: "draft_submitted" };

export function OrderRoom() {
  const { id } = useParams<{ id: string }>();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const { data, error, setData } = useApi<RoomData>(ready && user ? `/v1/market/orders/${id}` : null, [ready, user?.id]);
  if (ready && !user)
    return (
      <div className="mx-auto max-w-[640px] px-4 py-14 sm:px-6">
        <h1 className="text-[1.8rem] font-bold">ออเดอร์</h1>
        <p className="mt-2 text-ink-2">เข้าสู่ระบบด้วยบัญชีที่เกี่ยวข้องกับออเดอร์นี้</p>
        <ButtonLink href={`/login?next=/orders/${id}`} className="mt-6">
          เข้าสู่ระบบ
        </ButtonLink>
      </div>
    );
  if (error) return <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">{error}</p>;
  if (!data) return <DetailSkeleton />;
  return <Room d={data} onChange={setData} />;
}

function Room({ d, onChange }: { d: RoomData; onChange: (d: RoomData) => void }) {
  const { order: o, party, actingAsDemoCreator } = d;
  const isBuyer = party === "buyer";
  const canCreator = party === "creator" || actingAsDemoCreator;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const st = ORDER_STATUS[o.status];
  const stage = STAGE[o.status] ?? o.status;
  const at = ORDER_PATH.indexOf(stage);
  const offPath = at === -1;

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-muted">
        <Link href="/account#orders" className="hover:text-ink hover:underline">
          ออเดอร์ของฉัน
        </Link>{" "}
        / {o.id.slice(-6).toUpperCase()}
      </nav>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.6rem] font-bold leading-snug md:text-[2rem]">{o.title}</h1>
          <p className="mt-1 text-[14px] text-ink-2">
            {o.packageName} · {isBuyer ? <>ครีเอเตอร์ {d.creator ? <Link className="font-medium text-ink hover:underline" href={`/hire/creators/${d.creator.id}`}>{o.creatorName}</Link> : o.creatorName}</> : `ผู้ว่าจ้าง ${o.buyerName}`} · สร้าง {thDate(o.createdAt)}
          </p>
        </div>
        <p className="flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-[14px] font-medium">
          <Mark kind={st.mark} className={cn("h-4 w-4", st.mark === "tick" && "text-good")} /> {st.label}
        </p>
      </div>

      {actingAsDemoCreator && (
        <p className="mt-5 rounded-[14px] border border-dashed border-n-400 px-4 py-3 text-[14px] text-ink-2">
          ครีเอเตอร์คนนี้เป็นโปรไฟล์ตัวอย่าง คุณกดแทนครีเอเตอร์ได้ (ส่งร่าง แนบโพสต์ ตอบแชต) เพื่อลองดูทั้งเส้นทางของออเดอร์
        </p>
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          {/* the path */}
          <ol className="grid grid-cols-6 gap-1" aria-label="ขั้นตอนของออเดอร์">
            {ORDER_PATH.map((s, i) => {
              const done = !offPath && (i < at || o.status === "completed");
              const now_ = !offPath && i === at && o.status !== "completed";
              return (
                <li key={s} className="min-w-0">
                  <span className={cn("block h-1 rounded-full", done ? "bg-ink" : now_ ? "bg-lime" : "bg-n-200")} />
                  <span className={cn("mt-2 flex items-start gap-1 text-[12px] leading-snug", done || now_ ? "text-ink" : "text-muted")}>
                    <Mark kind={done ? "tick" : now_ ? "now" : "wait"} className={cn("hidden h-4 w-4 sm:block", done && "text-good")} />
                    <span className={cn(now_ && "font-semibold")}>{ORDER_STATUS[s].label}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          {/* what happens next */}
          <div className="mt-8">
            <NextStep d={d} isBuyer={isBuyer} canCreator={canCreator} now={now} onChange={onChange} />
          </div>

          {o.deliveries.length > 0 && (
            <section className="mt-10" aria-labelledby="dl-h">
              <h2 id="dl-h" className="text-[15px] font-semibold">
                งานที่ส่ง
              </h2>
              <ul className="mt-3 space-y-2">
                {o.deliveries.map((x, i) => (
                  <li key={i} className="rounded-[14px] border border-line bg-white px-4 py-3 text-[14px]">
                    <p className="flex flex-wrap items-center gap-2">
                      <b className="font-semibold">{x.kind === "draft" ? "ร่างคลิป" : "โพสต์จริง"}</b>
                      <span className="text-muted">{thDate(x.at, true)}</span>
                    </p>
                    {isStoredVideo(x.link) && (
                      <video src={x.link} controls playsInline preload="metadata" className="mt-2 aspect-[9/16] max-h-[420px] rounded-[12px] bg-ink" />
                    )}
                    <a href={x.link} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 break-all text-sky-deep hover:underline">
                      {isStoredFile(x.link) ? "เปิดไฟล์ที่แนบ" : x.link} <ExternalLink size={13} />
                    </a>
                    {x.note && <p className="mt-1 text-ink-2">{x.note}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Chat d={d} canCreator={canCreator} onChange={onChange} />

          <section className="mt-10" aria-labelledby="ev-h">
            <h2 id="ev-h" className="text-[15px] font-semibold">
              ประวัติ
            </h2>
            <ol className="mt-3 space-y-2.5">
              {[...o.events].reverse().map((e, i) => (
                <li key={i} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 text-[14px]">
                  <span className="tnum text-muted">{thDate(e.at, true)}</span>
                  <span>
                    <span className="font-medium">{ORDER_STATUS[e.status].label}</span>
                    <span className="text-ink-2">
                      {" "}
                      · {byLabel(e.by)}
                      {e.note ? ` · ${e.note}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[18px] border border-line bg-white p-5 text-[14px]">
            <p className="font-semibold">{isBuyer ? "ยอดที่คุณจ่าย" : "ยอดที่คุณจะได้รับ"}</p>
            <dl className="mt-3 space-y-1.5">
              <div className="flex justify-between">
                <dt className="text-ink-2">ราคางาน</dt>
                <dd className="tnum">{baht(o.price)}</dd>
              </div>
              {isBuyer ? (
                <div className="flex justify-between">
                  <dt className="text-ink-2">ค่าบริการ Safe Pay {FEES.buyerPct}%</dt>
                  <dd className="tnum">+{baht(o.buyerFee)}</dd>
                </div>
              ) : (
                <div className="flex justify-between">
                  <dt className="text-ink-2">ค่าบริการ {FEES.creatorPct}%</dt>
                  <dd className="tnum">−{baht(o.creatorFee)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-line-2 pt-1.5 text-[15px] font-semibold">
                <dt>{isBuyer ? "รวม" : "รับสุทธิ"}</dt>
                <dd className="tnum">{baht(isBuyer ? o.price + o.buyerFee : o.price - o.creatorFee)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[12px] text-muted">
              {o.status === "awaiting_payment" ? "ยังไม่ได้ชำระ" : o.status === "completed" ? "ปล่อยเงินให้ครีเอเตอร์แล้ว" : o.status === "cancelled" ? "ยกเลิก ไม่มีการเก็บเงิน" : "เงินพักไว้ที่ Safe Pay"} · ช่วงทดลองเป็นการจำลอง
            </p>
          </div>
          <div className="rounded-[18px] border border-line bg-white p-5 text-[14px]">
            <p className="font-semibold">ขอบเขตงาน</p>
            <ul className="mt-2 space-y-1.5">
              {o.deliverables.map((x) => (
                <li key={x} className="flex gap-2">
                  <Dash /> {x}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-ink-2">
              ส่งงานใน {o.days} วัน · ขอแก้ได้ {o.revisionsAllowed} ครั้ง (ใช้ไป {o.revisionsUsed})
            </p>
          </div>
          <div className="rounded-[18px] border border-line bg-white p-5 text-[14px]">
            <p className="font-semibold">ช่องทางติดต่อ</p>
            {d.contact ? (
              <p className="mt-1 text-ink-2">
                <b className="font-medium text-ink">@{d.contact.handle}</b> · ชำระแล้ว ทักกันนอกแชตได้ แต่ส่งงานและขอแก้ในหน้านี้ เพื่อให้ Safe Pay คุ้มครองทั้งสองฝ่าย
              </p>
            ) : (
              <p className="mt-1 text-ink-2">เปิดให้หลังชำระเงิน ก่อนหน้านั้นคุยในแชตของออเดอร์</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** files uploaded through Edity live in Vercel Blob */
const isStoredFile = (url: string) => /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url);
const isStoredVideo = (url: string) => isStoredFile(url) && /\.(mp4|mov|webm|m4v)$/i.test(url.split("?")[0]);

type UploadStatus = { ready: boolean; maxBytes: number; prefix: string };

/** uploads a draft clip straight from the browser to Vercel Blob, then hands back its URL */
function AttachFile({ orderId, onUploaded }: { orderId: string; onUploaded: (url: string) => void }) {
  const { data } = useApi<UploadStatus>("/v1/uploads/status");
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!data?.ready) return null;
  const mb = Math.round(data.maxBytes / 1024 / 1024);

  const send = async (f: File) => {
    setErr(null);
    setDone(null);
    if (f.size > data.maxBytes) return setErr(`ไฟล์ใหญ่เกิน ${mb} MB แนบเป็นลิงก์แทนได้`);
    setPct(0);
    try {
      const { upload } = await import("@vercel/blob/client");
      const token = getToken();
      // Blob paths are ASCII-safe; keep the extension so the player knows the type
      const ext = (/\.[a-z0-9]{2,5}$/i.exec(f.name)?.[0] ?? "").toLowerCase();
      const base = f.name.slice(0, f.name.length - ext.length).replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
      const name = `${base || "draft"}${ext}`;
      const blob = await upload(`${data.prefix}/orders/${orderId}/${name}`, f, {
        access: "public",
        handleUploadUrl: `${API_URL}/v1/uploads`,
        headers: token ? { authorization: `Bearer ${token}` } : undefined,
        clientPayload: JSON.stringify({ orderId }),
        multipart: f.size > 50 * 1024 * 1024,
        onUploadProgress: (p) => setPct(Math.round(p.percentage)),
      });
      onUploaded(blob.url);
      setDone(f.name);
    } catch {
      setErr("อัปโหลดไม่สำเร็จ ลองใหม่ หรือแนบเป็นลิงก์แทน");
    } finally {
      setPct(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
      <input
        ref={input}
        type="file"
        accept="video/*,image/*"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void send(f);
        }}
      />
      <Button variant="line" size="sm" onClick={() => input.current?.click()} disabled={pct !== null}>
        <Paperclip size={15} />
        {pct !== null ? `กำลังอัปโหลด ${pct}%` : "หรือแนบไฟล์คลิป"}
      </Button>
      {done && <span className="text-ink-2">แนบ {done} แล้ว</span>}
      {!done && pct === null && !err && <span className="text-muted">วิดีโอหรือรูป ไม่เกิน {mb} MB</span>}
      {err && (
        <span role="alert" className="text-bad">
          {err}
        </span>
      )}
    </div>
  );
}

const byLabel = (b: OrderParty) => (b === "buyer" ? "ผู้ว่าจ้าง" : b === "creator" ? "ครีเอเตอร์" : "ระบบ");

function NextStep({ d, isBuyer, canCreator, now, onChange }: { d: RoomData; isBuyer: boolean; canCreator: boolean; now: number; onChange: (d: RoomData) => void }) {
  const o = d.order;
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<OrderAction | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [disputing, setDisputing] = useState(false);
  const act = async (action: OrderAction) => {
    setBusy(action);
    setErr(null);
    try {
      onChange(await api<RoomData>(`/v1/market/orders/${o.id}/actions`, { body: { action, link: link.trim() || undefined, note: note.trim() || undefined } }));
      setLink("");
      setNote("");
      setDisputing(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const inputCls = "h-11 w-full rounded-[12px] border border-line bg-white px-3.5 text-[15px] outline-none placeholder:text-muted focus:border-sky-deep";
  const auto = o.autoAt ? timeLeft(o.autoAt, now) : null;
  const canDispute = ["in_progress", "draft_submitted", "revision_requested", "draft_approved", "posted"].includes(o.status) && (isBuyer || canCreator);

  let body: React.ReactNode = null;
  switch (o.status) {
    case "awaiting_payment":
      body = isBuyer ? (
        <>
          <p className="text-[15px]">ชำระ {baht(o.price + o.buyerFee)} เข้า Safe Pay แล้วครีเอเตอร์จะเริ่มงาน เงินยังไม่ถึงครีเอเตอร์จนคุณยืนยันโพสต์</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => void act("pay")} disabled={!!busy}>
              {busy === "pay" ? "กำลังชำระ…" : `ชำระ ${baht(o.price + o.buyerFee)} (จำลอง)`}
            </Button>
            <Button variant="quiet" onClick={() => void act("cancel")} disabled={!!busy}>
              ยกเลิกออเดอร์
            </Button>
          </div>
        </>
      ) : (
        <p className="text-[15px]">รอผู้ว่าจ้างชำระเงินเข้า Safe Pay</p>
      );
      break;
    case "in_progress":
    case "revision_requested":
      body = canCreator ? (
        <>
          <p className="text-[15px]">{o.status === "revision_requested" ? `ผู้ว่าจ้างขอแก้: “${o.events.at(-1)?.note ?? ""}”` : "ถ่ายและตัดเสร็จแล้ว แนบลิงก์ร่างให้ผู้ว่าจ้างตรวจก่อนลงจริง"}</p>
          <div className="mt-4 grid gap-2">
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="ลิงก์ร่างคลิป เช่น Google Drive หรือ TikTok แบบส่วนตัว" className={inputCls} inputMode="url" />
            <AttachFile orderId={o.id} onUploaded={setLink} />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ข้อความถึงผู้ว่าจ้าง (ไม่ใส่ก็ได้)" className={inputCls} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button onClick={() => void act("submit_draft")} disabled={!!busy || !link.trim()}>
              {ACTION_LABEL.submit_draft}
            </Button>
            <Link href="/studio" className="text-[14px] font-medium text-sky-deep hover:underline">
              ตัดคลิปนี้ด้วย Edity
            </Link>
          </div>
        </>
      ) : (
        <p className="text-[15px]">{o.status === "revision_requested" ? "ครีเอเตอร์กำลังแก้ตามที่คุณขอ" : "ครีเอเตอร์กำลังถ่ายและตัด จะส่งร่างให้ตรวจที่นี่"}</p>
      );
      break;
    case "draft_submitted":
      body = isBuyer ? (
        <>
          <p className="text-[15px]">ตรวจร่างด้านล่าง แล้วอนุมัติหรือขอแก้ {auto && <span className="text-ink-2">· ถ้าไม่ตอบ ระบบอนุมัติให้{auto.replace("อีก", "ใน")}</span>}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => void act("approve_draft")} disabled={!!busy}>
              {ACTION_LABEL.approve_draft}
            </Button>
          </div>
          <div className="mt-5 border-t border-line-2 pt-4">
            <label className="text-[14px] font-medium">
              ขอแก้ (เหลือ {o.revisionsAllowed - o.revisionsUsed} ครั้ง)
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="บอกจุดที่อยากให้แก้" className={cn(inputCls, "mt-1.5")} />
            </label>
            <Button variant="line" size="sm" className="mt-2" onClick={() => void act("request_revision")} disabled={!!busy || note.trim().length < 5 || o.revisionsUsed >= o.revisionsAllowed}>
              {ACTION_LABEL.request_revision}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-[15px]">ส่งร่างแล้ว รอผู้ว่าจ้างตรวจ {auto && <span className="text-ink-2">· ระบบอนุมัติให้อัตโนมัติ{auto.replace("อีก", "ใน")}</span>}</p>
      );
      break;
    case "draft_approved":
      body = canCreator ? (
        <>
          <p className="text-[15px]">ร่างผ่านแล้ว ลงโพสต์จริงแล้วแนบลิงก์โพสต์</p>
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="ลิงก์โพสต์จริง" className={cn(inputCls, "mt-4")} inputMode="url" />
          <Button className="mt-3" onClick={() => void act("submit_post")} disabled={!!busy || !link.trim()}>
            {ACTION_LABEL.submit_post}
          </Button>
        </>
      ) : (
        <p className="text-[15px]">อนุมัติร่างแล้ว รอครีเอเตอร์ลงโพสต์จริง</p>
      );
      break;
    case "posted":
      body = isBuyer ? (
        <>
          <p className="text-[15px]">
            เปิดดูโพสต์จริงจากลิงก์ด้านล่าง ถ้าถูกต้อง ยืนยันเพื่อปล่อยเงินให้ครีเอเตอร์ {auto && <span className="text-ink-2">· ระบบยืนยันให้อัตโนมัติ{auto.replace("อีก", "ใน")}</span>}
          </p>
          <Button className="mt-4" onClick={() => void act("confirm_post")} disabled={!!busy}>
            {ACTION_LABEL.confirm_post}
          </Button>
        </>
      ) : (
        <p className="text-[15px]">ลงโพสต์แล้ว รอผู้ว่าจ้างยืนยัน แล้ว Safe Pay ปล่อยเงิน</p>
      );
      break;
    case "completed":
      body = isBuyer && !o.review ? <ReviewForm order={o} onDone={onChange} /> : (
        <p className="text-[15px]">
          งานเสร็จแล้ว ปล่อยเงิน {baht(o.price - o.creatorFee)} ให้ครีเอเตอร์
          {o.review && (
            <span className="mt-2 block text-ink-2">
              รีวิว {o.review.rating.toFixed(1)} ดาว: “{o.review.text}”
            </span>
          )}
        </p>
      );
      break;
    default:
      body = <p className="text-[15px]">{ORDER_STATUS[o.status].hint || ORDER_STATUS[o.status].label}</p>;
  }

  return (
    <Note tone={o.status === "completed" ? "white" : "sky"} tilt={-0.4} tape={false} className="!px-5 !py-5">
      <p className="text-[13px] font-semibold text-sky-ink">ขั้นต่อไป</p>
      <div className="mt-1.5 text-ink">{body}</div>
      {err && (
        <p role="alert" className="mt-3 text-[14px] text-bad">
          {err}
        </p>
      )}
      {canDispute && (
        <div className="mt-5 border-t border-ink/10 pt-3">
          {disputing ? (
            <div className="grid gap-2">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="อธิบายปัญหา อย่างน้อย 10 ตัวอักษร" className={inputCls} />
              <div className="flex gap-2">
                <Button variant="danger" size="sm" onClick={() => void act("dispute")} disabled={!!busy || note.trim().length < 10}>
                  แจ้งปัญหาให้ทีม Edity
                </Button>
                <Button variant="quiet" size="sm" onClick={() => setDisputing(false)}>
                  ยกเลิก
                </Button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setDisputing(true)} className="text-[13px] text-ink-2 underline-offset-2 hover:text-ink hover:underline">
              มีปัญหากับออเดอร์นี้
            </button>
          )}
        </div>
      )}
    </Note>
  );
}

function ReviewForm({ order, onDone }: { order: Order; onDone: (d: RoomData) => void }) {
  const [scores, setScores] = useState({ response: 5, service: 5, skill: 5, value: 5 });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const LABEL = { response: "ตอบไว", service: "บริการ", skill: "ฝีมือ", value: "คุ้มราคา" } as const;
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await api<RoomData>(`/v1/market/orders/${order.id}/review`, { body: { scores, text: text.trim() } }));
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div>
      <p className="text-[15px]">งานเสร็จแล้ว ให้คะแนนครีเอเตอร์ เพื่อช่วยแบรนด์อื่นตัดสินใจ</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {(Object.keys(LABEL) as (keyof typeof LABEL)[]).map((k) => (
          <div key={k} className="flex items-center justify-between gap-3 text-[14px]">
            <span>{LABEL[k]}</span>
            <span className="flex" role="radiogroup" aria-label={LABEL[k]}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={scores[k] === n} aria-label={`${n} ดาว`} onClick={() => setScores({ ...scores, [k]: n })} className="p-0.5">
                  <Star size={18} className={n <= scores[k] ? "fill-star text-star" : "text-n-300"} />
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="เล่าสั้น ๆ ว่าทำงานด้วยแล้วเป็นยังไง" className="mt-3 w-full resize-none rounded-[12px] border border-line bg-white px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted focus:border-sky-deep" />
      {err && <p className="mt-2 text-[14px] text-bad">{err}</p>}
      <Button className="mt-3" onClick={() => void submit()} disabled={busy || text.trim().length < 5}>
        ส่งรีวิว
      </Button>
    </div>
  );
}

function Chat({ d, canCreator, onChange }: { d: RoomData; canCreator: boolean; onChange: (d: RoomData) => void }) {
  const o = d.order;
  const [text, setText] = useState("");
  const [asCreator, setAsCreator] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const me: OrderParty = d.party === "creator" || (asCreator && d.actingAsDemoCreator) ? "creator" : "buyer";
  // keep the newest message in view without scrolling the page itself
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [o.messages.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      onChange(await api<RoomData>(`/v1/market/orders/${o.id}/messages`, { body: { text: text.trim(), as: asCreator && d.actingAsDemoCreator ? "creator" : undefined } }));
      setText("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-10" aria-labelledby="chat-h">
      <h2 id="chat-h" className="text-[15px] font-semibold">
        แชต
      </h2>
      <div className="mt-3 rounded-[18px] border border-line bg-white">
        <div ref={box} className="max-h-[360px] space-y-2.5 overflow-y-auto p-4">
          {o.messages.length === 0 && <p className="text-center text-[14px] text-muted">ยังไม่มีข้อความ ทักไปคุยรายละเอียดได้เลย</p>}
          {o.messages.map((m) =>
            m.from === "system" ? (
              <p key={m.id} className="mx-auto max-w-[90%] text-center text-[12px] text-muted">
                {m.text}
              </p>
            ) : (
              <div key={m.id} className={cn("flex", m.from === me ? "justify-end" : "justify-start")}>
                <p className={cn("max-w-[78%] rounded-[16px] px-3.5 py-2 text-[14px] leading-relaxed", m.from === me ? "bg-ink text-white" : "bg-n-100 text-ink")}>
                  <span className="mb-0.5 block text-[11px] opacity-70">
                    {m.from === "buyer" ? o.buyerName : o.creatorName} · {thDate(m.at, true)}
                  </span>
                  {m.text}
                </p>
              </div>
            ),
          )}
        </div>
        <form onSubmit={send} className="flex items-center gap-2 border-t border-line-2 p-2 pl-4">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={o.contactUnlocked ? "พิมพ์ข้อความ" : "พิมพ์ข้อความ (เบอร์และ LINE แลกได้หลังชำระเงิน)"} className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" aria-label="ข้อความ" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="ส่งข้อความ" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30">
            <Send size={16} />
          </button>
        </form>
      </div>
      {d.actingAsDemoCreator && canCreator && (
        <label className="mt-2 flex items-center gap-2 text-[13px] text-ink-2">
          <input type="checkbox" checked={asCreator} onChange={(e) => setAsCreator(e.target.checked)} className="accent-[var(--ink)]" />
          ตอบในนามครีเอเตอร์ตัวอย่าง
        </label>
      )}
    </section>
  );
}

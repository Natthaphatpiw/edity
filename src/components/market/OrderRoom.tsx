"use client";

/**
 * One order, for both sides. The next step is on top; the contract, parcel, ad code, project file,
 * chat and history are quiet sections under it. Money always comes from the API's own numbers.
 */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Send, ShieldCheck } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { isStoredFile } from "@/lib/api/blob-upload";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { OrderDelivery, OrderParty, OrderStatus } from "@/lib/api/types";
import { FEES } from "@/lib/api/types";
import { ORDER_PATH, ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, Mark } from "@/components/ui/Marks";
import { DetailSkeleton } from "@/components/templates/TemplateDetail";
import { Problem } from "@/components/workspace/Modal";
import { Panel, ParcelPanel, ProjectPanel, SparkPanel, TermsPanel } from "@/components/deals/OrderPanels";
import { Dispute, NextStep } from "@/components/deals/OrderSteps";
import { BriefFacts, type RoomData } from "@/components/deals/shared";
import { Facts } from "@/components/ui/Facts";

/** where an off-path status sits on the drawn path */
const STAGE: Partial<Record<OrderStatus, OrderStatus>> = { revision_requested: "draft_submitted" };
const LIVE: OrderStatus[] = ["awaiting_payment", "in_progress", "draft_submitted", "revision_requested", "draft_approved", "posted", "disputed"];
const DISPUTABLE: OrderStatus[] = ["in_progress", "draft_submitted", "revision_requested", "draft_approved", "posted"];
const REFRESH_MS = 45_000;

export function OrderRoom() {
  const { id } = useParams<{ id: string }>();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const { data, error, reload, setData } = useApi<RoomData>(ready && user ? `/v1/market/orders/${encodeURIComponent(id)}` : null, [ready, user?.id]);
  const live = !!data && LIVE.includes(data.order.status);
  // the other side works in this room too: look again while the page is in view
  useEffect(() => {
    if (!live) return;
    const look = () => document.visibilityState === "visible" && reload();
    const t = setInterval(look, REFRESH_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", look);
    };
  }, [live, reload]);

  if (ready && !user)
    return (
      <div className="mx-auto max-w-[640px] px-4 py-14 sm:px-6">
        <h1 className="text-2xl font-bold">ออเดอร์</h1>
        <p className="mt-2 text-ink-2">เข้าสู่ระบบด้วยบัญชีที่เกี่ยวข้องกับออเดอร์นี้</p>
        <ButtonLink href={signInHref(`/orders/${id}`)} className="mt-6">
          เข้าสู่ระบบ
        </ButtonLink>
      </div>
    );
  // asking again also drops a look that started before this change, so old news never lands on top
  const changed = (d: RoomData) => {
    setData(d);
    reload();
  };
  if (data) return <Room d={data} stale={error} onChange={changed} />;
  if (error)
    return (
      <div className="mx-auto max-w-[640px] px-4 py-14 sm:px-6">
        <h1 className="text-2xl font-bold">เปิดออเดอร์นี้ไม่ได้</h1>
        <p className="mt-2 text-ink-2">{error}</p>
        <Button variant="line" className="mt-5" onClick={reload}>
          ลองอีกครั้ง
        </Button>
      </div>
    );
  return <DetailSkeleton />;
}

function Room({ d, stale, onChange }: { d: RoomData; stale: string | null; onChange: (d: RoomData) => void }) {
  const { order: o, party, actingAsDemoCreator } = d;
  const isBuyer = party === "buyer";
  const canCreator = party === "creator" || actingAsDemoCreator;
  const [now, setNow] = useState(() => Date.now());
  const [disputing, setDisputing] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const st = ORDER_STATUS[o.status];
  const path = o.needsPost === false ? ORDER_PATH.filter((s) => s !== "draft_approved" && s !== "posted") : ORDER_PATH;
  const at = path.indexOf(STAGE[o.status] ?? o.status);
  const panel = { d, isBuyer, canCreator, onChange };
  const hasBrief = !!d.brief && (!!d.brief.body || Object.keys(d.brief.details).length > 0 || d.brief.threeHooks || d.brief.evergreen);

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-10 pt-8 sm:px-6 md:pt-10 short:pt-5">
      <nav aria-label="ตำแหน่ง" className="text-sm text-ink-2 print:hidden">
        <Link href={isBuyer ? "/employer/orders" : "/hub/deals"} className="inline-flex min-h-8 items-center hover:text-ink hover:underline pointer-coarse:min-h-11">
          {isBuyer ? "ออเดอร์ของฉัน" : "งานที่แบรนด์ส่งมา"}
        </Link>{" "}
        / {o.id.slice(-6).toUpperCase()}
      </nav>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-[320px]">
          <h1 className="break-words text-2xl font-bold leading-snug md:text-3xl">{o.title}</h1>
          <Facts className="tnum mt-1 text-sm text-ink-2">
            {isBuyer ? (
              <>
                ครีเอเตอร์{" "}
                {d.creator ? (
                  <Link className="font-medium text-ink hover:underline" href={`/hire/creators/${d.creator.id}`}>
                    {o.creatorName}
                  </Link>
                ) : (
                  o.creatorName
                )}
              </>
            ) : (
              <>แบรนด์ {o.buyerName}</>
            )}
            {o.packageName}
            {`สร้างเมื่อ ${thDate(o.createdAt)}`}
          </Facts>
        </div>
        <p className="flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium">
          <Mark kind={st.mark} className={cn("h-4 w-4", st.mark === "tick" && "text-good")} /> {st.label}
        </p>
      </div>

      {actingAsDemoCreator && (
        <p className="mt-5 rounded-xl bg-desk-2 px-4 py-3 text-sm text-ink-2">
          ครีเอเตอร์คนนี้เป็นโปรไฟล์ตัวอย่าง คุณกดแทนครีเอเตอร์ได้เพื่อลองดูทั้งเส้นทางของงาน ไม่มีการเก็บเงินจริง
        </p>
      )}

      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_290px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {at >= 0 && (
            <ol className="grid auto-cols-fr grid-flow-col gap-1" aria-label="ขั้นตอนของออเดอร์">
              {path.map((s, i) => {
                const done = i < at || o.status === "completed";
                const here = i === at && o.status !== "completed";
                return (
                  <li key={s} className="min-w-0" aria-current={here ? "step" : undefined}>
                    <span className={cn("block h-1 rounded-full", done ? "bg-ink" : here ? "bg-lime" : "bg-n-200")} />
                    <span className={cn("mt-2 hidden items-start gap-1 text-xs leading-snug sm:flex", done || here ? "text-ink" : "text-ink-2", here && "font-semibold")}>
                      <Mark kind={done ? "tick" : here ? "now" : "wait"} className={cn("h-4 w-4", done && "text-good")} />
                      {ORDER_STATUS[s].label}
                    </span>
                    {/* a phone has no room for six names; the badge above says which step this is */}
                    <span className="sr-only sm:hidden">{ORDER_STATUS[s].label}</span>
                  </li>
                );
              })}
            </ol>
          )}

          <section aria-labelledby="next-h" className="mt-6 rounded-2xl bg-note-sky/55 px-5 py-5 sm:px-6 sm:py-6">
            {/* a new status is a new form: nothing typed for the last step carries over */}
            <NextStep key={o.status} d={d} isBuyer={isBuyer} canCreator={canCreator} now={now} onChange={onChange} />
          </section>
          {stale && <Problem className="mt-3">หน้านี้อาจไม่ใช่ข้อมูลล่าสุด {stale}</Problem>}

          <div className="mt-4">
            {o.deliveries.length > 0 && (
              <Panel id="work" title="งานที่ส่ง">
                <ul className="space-y-2">
                  {[...o.deliveries].reverse().map((x) => (
                    <Delivery key={`${x.at}-${x.kind}`} x={x} />
                  ))}
                </ul>
              </Panel>
            )}
            {hasBrief && d.brief && (
              <Panel id="brief" title="บรีฟ">
                {d.brief.body && <p className="mb-3 whitespace-pre-line break-words">{d.brief.body}</p>}
                <BriefFacts details={d.brief.details} evergreen={d.brief.evergreen} threeHooks={d.brief.threeHooks} />
              </Panel>
            )}
            {o.status !== "awaiting_payment" && (
              <>
                <ParcelPanel {...panel} />
                <SparkPanel {...panel} />
                <ProjectPanel {...panel} />
                <TermsPanel d={d} />
              </>
            )}
            <Chat d={d} canCreator={canCreator} onChange={onChange} />
            <History d={d} />
          </div>
        </div>

        <aside className="space-y-6 text-sm lg:sticky lg:top-24 lg:self-start low:static">
          <Money d={d} isBuyer={isBuyer} />
          <div>
            <h2 className="font-semibold">ขอบเขตงาน</h2>
            <ul className="mt-2 space-y-1.5">
              {o.deliverables.map((x, i) => (
                <li key={i} className="flex gap-2">
                  <Dash /> <span className="min-w-0 break-words">{x}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-ink-2">
              ส่งร่างใน {o.days} วัน ขอแก้ได้ {o.revisionsAllowed} ครั้ง ใช้ไป {o.revisionsUsed}
            </p>
          </div>
          <Contact d={d} isBuyer={isBuyer} />
          {DISPUTABLE.includes(o.status) && (isBuyer || canCreator) && (
            <Button variant="quiet" size="sm" className="-ml-3.5 min-h-11 print:hidden" onClick={() => setDisputing(true)}>
              มีปัญหากับออเดอร์นี้
            </Button>
          )}
        </aside>
      </div>
      {disputing && <Dispute d={d} onChange={onChange} onClose={() => setDisputing(false)} />}
    </div>
  );
}

function Money({ d, isBuyer }: { d: RoomData; isBuyer: boolean }) {
  const o = d.order;
  const row = (k: string, v: string) => (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-2">{k}</dt>
      <dd className="tnum">{v}</dd>
    </div>
  );
  return (
    <div className="rounded-2xl border border-line bg-white p-5">
      <h2 className="font-semibold">{isBuyer ? "ยอดที่คุณจ่าย" : "ยอดที่คุณจะได้รับ"}</h2>
      <dl className="mt-3 space-y-1.5">
        {row("ราคางาน", baht(o.price))}
        {o.editableHandoff && row("ไฟล์โปรเจกต์ Edity", `+${baht(isBuyer ? FEES.editableHandoffThb : FEES.editableHandoffCreatorThb)}`)}
        {isBuyer ? (o.buyerFee > 0 ? row("ค่าบริการ Safe Pay", `+${baht(o.buyerFee)}`) : row("ค่าบริการ Safe Pay", "ไม่มี")) : row(o.isByoc ? "ค่าบริการ ลูกค้าที่คุณพามา" : "ค่าบริการ Edity", `−${baht(o.creatorFee)}`)}
        <div className="flex justify-between gap-4 border-t border-line-2 pt-2 text-base font-semibold">
          <dt>{isBuyer ? "รวม" : "รับสุทธิ"}</dt>
          <dd className="tnum">{baht(isBuyer ? d.payable : d.creatorNet)}</dd>
        </div>
      </dl>
      <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-ink-2">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-good" aria-hidden />
        <span>
          {d.freePay ? "รายการนี้ไม่มีการเก็บเงินจริง" : o.status === "completed" ? "ปล่อยเงินให้ครีเอเตอร์แล้ว" : "Safe Pay พักเงินไว้จนงานเสร็จตามข้อตกลง"}
          {o.taxInvoiceNo && <span className="block">ใบกำกับภาษีเลขที่ {o.taxInvoiceNo}</span>}
        </span>
      </p>
    </div>
  );
}

function Contact({ d, isBuyer }: { d: RoomData; isBuyer: boolean }) {
  const c = d.contact;
  const ways = c ? ([["LINE", c.line], ["โทร", c.phone], ["อีเมล", c.email]] as const).filter(([, v]) => v) : [];
  return (
    <div>
      <h2 className="font-semibold">ช่องทางติดต่อ</h2>
      {!c ? (
        <p className="mt-1 text-ink-2">เปิดให้หลังชำระเงิน ก่อนหน้านั้นคุยในแชตของออเดอร์</p>
      ) : (
        <>
          {isBuyer && ways.length > 0 && (
            <dl className="mt-1.5 space-y-1">
              {ways.map(([k, v]) => (
                <div key={k} className="flex gap-3">
                  <dt className="w-12 shrink-0 text-ink-2">{k}</dt>
                  <dd className="min-w-0 break-all font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-1.5 text-ink-2">คุยกันนอกหน้านี้ได้ แต่ส่งงานและขอแก้ที่นี่ Safe Pay จะได้คุ้มครองทั้งสองฝ่าย</p>
        </>
      )}
    </div>
  );
}

/* ---------------- what was sent ---------------- */

/** files uploaded through Edity open in the page; everything else is a link */
const isStoredVideo = (url: string) => isStoredFile(url) && /\.(mp4|mov|webm|m4v)$/i.test(url.split("?")[0]);

function Delivery({ x }: { x: OrderDelivery }) {
  // every refresh signs the file's address again; a clip that is playing keeps the one it started with
  const [src, setSrc] = useState(x.link);
  const review = x.link.startsWith("/review/");
  return (
    <li className="rounded-xl border border-line bg-white px-4 py-3">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <b className="font-semibold">{x.kind === "draft" ? "ร่างคลิป" : "โพสต์จริง"}</b>
        <span className="text-sm text-ink-2">{thDate(x.at, true)}</span>
      </p>
      {isStoredVideo(src) && (
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          // the address runs out after a while: pick up the newest one
          onError={() => src !== x.link && setSrc(x.link)}
          className="mt-2 aspect-[9/16] max-h-[420px] rounded-xl bg-ink print:hidden"
        />
      )}
      {review ? (
        <Link href={x.link} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-sky-deep hover:underline">
          เปิดห้องตรวจ <ExternalLink size={13} aria-hidden />
        </Link>
      ) : (
        <a href={x.link} target="_blank" rel="noreferrer noopener nofollow" className="inline-flex min-h-10 items-center gap-1.5 break-all font-medium text-sky-deep hover:underline">
          {isStoredFile(x.link) ? "เปิดไฟล์ที่แนบ" : x.link} <ExternalLink size={13} className="shrink-0" aria-hidden />
        </a>
      )}
      {x.note && <p className="whitespace-pre-line text-ink-2">{x.note}</p>}
    </li>
  );
}

function History({ d }: { d: RoomData }) {
  const BY: Record<OrderParty, string> = { buyer: "แบรนด์", creator: "ครีเอเตอร์", system: "ระบบ" };
  return (
    <details className="border-t border-line-2 py-4 print:hidden">
      <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">ประวัติ</summary>
      <ol className="mt-2 space-y-2.5">
        {[...d.order.events].reverse().map((e, i) => (
          <li key={i} className="grid grid-cols-1 gap-x-3 text-sm sm:grid-cols-[120px_minmax(0,1fr)]">
            <span className="tnum text-ink-2">{thDate(e.at, true)}</span>
            <span className="min-w-0 break-words">
              <span className="font-medium">{ORDER_STATUS[e.status].label}</span>
              <span className="text-ink-2">
                {" "}
                โดย{BY[e.by]} {e.note}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/* ---------------- chat ---------------- */

function Chat({ d, canCreator, onChange }: { d: RoomData; canCreator: boolean; onChange: (d: RoomData) => void }) {
  const o = d.order;
  const [text, setText] = useState("");
  const [asCreator, setAsCreator] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const playing = asCreator && d.actingAsDemoCreator;
  const me: OrderParty = d.party === "creator" || playing ? "creator" : "buyer";
  // keep the newest message in view without scrolling the page itself
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [o.messages.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      onChange(await api<RoomData>(`/v1/market/orders/${o.id}/messages`, { body: { text: text.trim(), as: playing ? "creator" : undefined } }));
      setText("");
    } catch (er) {
      setErr(`ส่งข้อความไม่สำเร็จ ${(er as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="chat-h" className="border-t border-line-2 py-6 print:hidden">
      <h2 id="chat-h" className="text-base font-semibold">
        แชต
      </h2>
      <div className="mt-3 rounded-2xl border border-line bg-white">
        <div ref={box} role="log" aria-label="ข้อความในออเดอร์" tabIndex={0} className="max-h-[360px] space-y-2.5 overflow-y-auto p-4">
          {o.messages.length === 0 && <p className="text-center text-sm text-ink-2">ยังไม่มีข้อความ ทักไปคุยรายละเอียดได้เลย</p>}
          {o.messages.map((m) =>
            m.from === "system" ? (
              <p key={m.id} className="mx-auto max-w-[90%] text-center text-sm text-ink-2">
                {m.text.replaceAll(" · ", ", ")}
              </p>
            ) : (
              <div key={m.id} className={cn("flex", m.from === me ? "justify-end" : "justify-start")}>
                <p className={cn("max-w-[80%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed", m.from === me ? "bg-ink text-white" : "bg-n-100 text-ink")}>
                  <span className={cn("mb-0.5 block text-xs", m.from === me ? "text-white/75" : "text-ink-2")}>
                    {m.from === "buyer" ? o.buyerName : o.creatorName} <span className="tnum ml-1.5">{thDate(m.at, true)}</span>
                  </span>
                  {m.text}
                </p>
              </div>
            ),
          )}
        </div>
        <form onSubmit={send} className="flex items-center gap-2 border-t border-line-2 p-2 pl-4">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder={o.contactUnlocked ? "พิมพ์ข้อความ" : "พิมพ์ข้อความ เบอร์และ LINE แลกได้หลังชำระเงิน"}
            className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
            aria-label="ข้อความ"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label="ส่งข้อความ" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-30">
            <Send size={16} aria-hidden />
          </button>
        </form>
      </div>
      <Problem className="mt-2">{err}</Problem>
      {d.actingAsDemoCreator && canCreator && (
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink-2">
          <input type="checkbox" checked={asCreator} onChange={(e) => setAsCreator(e.target.checked)} className="size-[18px] shrink-0 accent-[var(--ink)]" />
          ตอบในนามครีเอเตอร์ตัวอย่าง
        </label>
      )}
    </section>
  );
}

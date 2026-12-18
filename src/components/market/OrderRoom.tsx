"use client";

/**
 * One order, for both sides. The conversation, with everything that happened in it, is at the left;
 * the one thing to do next, the money and the deal itself are at the right. On a phone the next step
 * comes first. Money always comes from the API's own numbers.
 */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ExternalLink } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { isStoredFile } from "@/lib/api/blob-upload";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { OrderDelivery, OrderEvent, OrderMessage, OrderParty, OrderStatus, Paged } from "@/lib/api/types";
import { FEES, REMOVED_NOTES } from "@/lib/api/types";
import { CHAT_PAGE, withNewest, withOlder, type Chat as ChatPages } from "@/lib/market/chat";
import { ORDER_PATH, ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Pair, Tag } from "@/components/ui/Card";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { Dash } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { Empty, Switch } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Panel, ParcelPanel, ProjectPanel, SparkPanel, TermsPanel } from "@/components/deals/OrderPanels";
import { Dispute, NextStep } from "@/components/deals/OrderSteps";
import { BriefFacts, roomPath, type RoomData } from "@/components/deals/shared";
import { BLOCKED_HREF } from "@/components/safety/BlockDialog";
import { ReportButton, SafetyMenu } from "@/components/safety/SafetyMenu";
import { Face } from "./Cover";
import { Crumb, NotHere, SplitSkeleton } from "./Shape";

/** where an off-path status sits on the drawn path */
const STAGE: Partial<Record<OrderStatus, OrderStatus>> = { revision_requested: "draft_submitted" };
const LIVE: OrderStatus[] = ["awaiting_payment", "in_progress", "draft_submitted", "revision_requested", "draft_approved", "posted", "disputed"];
const DISPUTABLE: OrderStatus[] = ["in_progress", "draft_submitted", "revision_requested", "draft_approved", "posted"];
const REFRESH_MS = 45_000;

export function OrderRoom() {
  const { id } = useParams<{ id: string }>();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const { data, error, reload, setData } = useApi<RoomData>(ready && user ? roomPath(id) : null, [ready, user?.id]);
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
      <NotHere icon="briefcase" title="ออเดอร์" action={<ButtonLink href={signInHref(`/orders/${id}`)}>เข้าสู่ระบบ</ButtonLink>}>
        เข้าสู่ระบบด้วยบัญชีที่เกี่ยวข้องกับออเดอร์นี้
      </NotHere>
    );
  // asking again also drops a look that started before this change, so old news never lands on top
  const changed = (d: RoomData) => {
    setData(d);
    reload();
  };
  if (data) return <Room d={data} stale={error} onChange={changed} onReload={reload} />;
  if (error)
    return (
      <Page narrow>
        <Empty
          icon="briefcase"
          title="เปิดออเดอร์นี้ไม่ได้"
          action={
            <Button variant="line" onClick={reload}>
              ลองอีกครั้ง
            </Button>
          }
        >
          {error}
        </Empty>
      </Page>
    );
  return <SplitSkeleton title />;
}

function Room({ d, stale, onChange, onReload }: { d: RoomData; stale: string | null; onChange: (d: RoomData) => void; onReload: () => void }) {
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
    <Page>
      <div className="print:hidden">
        <Crumb href={isBuyer ? "/employer/orders" : "/hub/deals"} up={isBuyer ? "ออเดอร์ของฉัน" : "งานที่แบรนด์ส่งมา"}>
          {o.id.slice(-6).toUpperCase()}
        </Crumb>
      </div>
      <PageHead
        title={<span className="break-words">{o.title}</span>}
        sub={
          <Facts as="span" className="tnum">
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
            {o.packageName || null}
            {`สร้างเมื่อ ${thDate(o.createdAt)}`}
          </Facts>
        }
      />

      {actingAsDemoCreator && (
        <p className="mt-4 rounded-2xl bg-white/70 px-4 py-3 text-sm text-n-700">
          ครีเอเตอร์คนนี้เป็นโปรไฟล์ตัวอย่าง คุณกดแทนครีเอเตอร์ได้เพื่อลองดูทั้งเส้นทางของงาน ไม่มีการเก็บเงินจริง
        </p>
      )}

      {/* a phone reads down: next step, money, conversation, the deal */}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-5 md:gap-5 lg:grid-cols-[minmax(0,1fr)_372px] lg:grid-rows-[auto_1fr]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:col-start-2 lg:row-start-1">
          <Card aria-labelledby="next-h" className="@container">
            <div className="mb-3 flex items-center justify-between gap-3">
              <Tag tone={STATE_TONE[o.status] ?? "sky"}>{st.label}</Tag>
              {at >= 0 && (
                // the steps by name are in the deal card
                <span aria-hidden className="flex w-28 gap-1 print:hidden">
                  {path.map((s, i) => (
                    <span key={s} className={cn("h-1.5 flex-1 rounded-full", i < at || o.status === "completed" ? "bg-ink" : i === at ? "bg-sky" : "bg-n-200")} />
                  ))}
                </span>
              )}
            </div>
            {/* a new status is a new form: nothing typed for the last step carries over */}
            <NextStep key={o.status} d={d} isBuyer={isBuyer} canCreator={canCreator} now={now} onChange={onChange} />
            {stale && <Problem className="mt-4">หน้านี้อาจไม่ใช่ข้อมูลล่าสุด {stale}</Problem>}
          </Card>
          <Money d={d} isBuyer={isBuyer} />
        </div>

        <div className="@container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Chat d={d} canCreator={canCreator} onChange={onChange} onBlocked={onReload} />
          {o.deliveries.length > 0 && (
            <Card id="work" aria-labelledby="work-h" className="scroll-mt-28">
              <CardHead id="work-h" title="งานที่ส่ง" />
              <ul className="mt-1 divide-y divide-line-2">
                {[...o.deliveries].reverse().map((x) => (
                  <Delivery key={`${x.at}-${x.kind}`} x={x} />
                ))}
              </ul>
            </Card>
          )}
          {/* what was agreed, and what travels with it */}
          <div className="card divide-y divide-line-2">
            <Panel id="scope" title="ขอบเขตงาน" aside={`ส่งร่างใน ${o.days} วัน ขอแก้ได้ ${o.revisionsAllowed} ครั้ง ใช้ไป ${o.revisionsUsed}`}>
              <ul className="space-y-1">
                {o.deliverables.map((x, i) => (
                  <li key={i} className="flex gap-2.5">
                    <Dash /> <span className="min-w-0 break-words">{x}</span>
                  </li>
                ))}
              </ul>
            </Panel>
            {hasBrief && d.brief && (
              <Panel id="brief" title="บรีฟ">
                {d.brief.body && <p className="max-w-[68ch] whitespace-pre-line break-words">{d.brief.body}</p>}
                <BriefFacts details={d.brief.details} evergreen={d.brief.evergreen} threeHooks={d.brief.threeHooks} className="mt-1" />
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
          </div>
        </div>

        <Card as="aside" aria-labelledby="deal-h" className="min-w-0 lg:col-start-2 lg:row-start-2">
          <CardHead id="deal-h" title="ดีลนี้" />
          {/* off the path there are no steps, and no line under the heading */}
          {at >= 0 && <Steps o={o} path={path} at={at} />}
          <Contact d={d} isBuyer={isBuyer} first={at < 0} />
          <History d={d} />
          {DISPUTABLE.includes(o.status) && (isBuyer || canCreator) && (
            <Button variant="line" className="mt-3 w-full print:hidden" onClick={() => setDisputing(true)}>
              มีปัญหากับออเดอร์นี้
            </Button>
          )}
        </Card>
      </div>
      {disputing && <Dispute d={d} onChange={onChange} onClose={() => setDisputing(false)} />}
    </Page>
  );
}

const STATE_TONE: Partial<Record<OrderStatus, "plain" | "good" | "warn" | "bad">> = { awaiting_payment: "warn", completed: "good", cancelled: "plain", refunded: "plain", disputed: "bad" };

/** the whole way from payment to the end, with the day each part was reached */
function Steps({ o, path, at }: { o: RoomData["order"]; path: OrderStatus[]; at: number }) {
  return (
    <ol className="mt-3" aria-label="ขั้นตอนของออเดอร์">
      {path.map((s, i) => {
        const done = i < at || o.status === "completed";
        const here = i === at && o.status !== "completed";
        // a step is over when the next one began
        const when = done ? o.events.findLast((e) => e.status === (path[i + 1] ?? s))?.at : undefined;
        return (
          <li key={s} aria-current={here ? "step" : undefined} className="relative flex gap-3 pb-3.5 last:pb-0">
            {i < path.length - 1 && <span aria-hidden className={cn("absolute bottom-0 left-[6px] top-5 w-0.5 rounded-full", done ? "bg-ink" : "bg-n-200")} />}
            <span aria-hidden className={cn("relative mt-[5px] size-3.5 shrink-0 rounded-full", done ? "bg-ink" : here ? "bg-sky ring-4 ring-sky-tint" : "bg-n-200")} />
            <span className={cn("min-w-0 flex-1 text-[0.9375rem]", here ? "font-medium" : !done && "text-ink-2")}>
              {ORDER_STATUS[s].label}
              {done && <span className="sr-only"> ผ่านแล้ว</span>}
            </span>
            {when && <span className="tnum shrink-0 pt-px text-sm text-ink-2">{thDate(when)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Money({ d, isBuyer }: { d: RoomData; isBuyer: boolean }) {
  const o = d.order;
  return (
    <Card tone="sky" aria-labelledby="money-h">
      <h2 id="money-h" className="text-sm font-medium text-n-700">
        {isBuyer ? "ยอดที่คุณจ่าย" : "ยอดที่คุณจะได้รับ"}
      </h2>
      <p className="tnum text-3xl font-semibold">{baht(isBuyer ? d.payable : d.creatorNet)}</p>
      <dl className="mt-2 divide-y divide-line">
        <Pair name="ราคางาน">{baht(o.price)}</Pair>
        {o.editableHandoff && <Pair name="ไฟล์โปรเจกต์ Edity">{`+${baht(isBuyer ? FEES.editableHandoffThb : FEES.editableHandoffCreatorThb)}`}</Pair>}
        {isBuyer ? (
          <Pair name="ค่าบริการ Safe Pay">{o.buyerFee > 0 ? `+${baht(o.buyerFee)}` : "ไม่มี"}</Pair>
        ) : (
          <Pair name={o.isByoc ? "ค่าบริการ ลูกค้าที่คุณพามา" : "ค่าบริการ Edity"}>{`−${baht(o.creatorFee)}`}</Pair>
        )}
      </dl>
      <p className="mt-2 flex items-start gap-2.5 text-sm text-n-700">
        <Duo name="shield" size={20} />
        <span>
          {d.freePay ? "รายการนี้ไม่มีการเก็บเงินจริง" : o.status === "completed" ? "ปล่อยเงินให้ครีเอเตอร์แล้ว" : "Safe Pay พักเงินไว้จนงานเสร็จตามข้อตกลง"}
          {o.taxInvoiceNo && <span className="block">ใบกำกับภาษีเลขที่ {o.taxInvoiceNo}</span>}
        </span>
      </p>
    </Card>
  );
}

function Contact({ d, isBuyer, first }: { d: RoomData; isBuyer: boolean; first: boolean }) {
  const c = d.contact;
  const ways = c ? ([["LINE", c.line], ["โทร", c.phone], ["อีเมล", c.email]] as const).filter(([, v]) => v) : [];
  return (
    <div className={first ? "mt-2" : "mt-4 border-t border-line-2 pt-4"}>
      <h3 className="text-base font-semibold">ช่องทางติดต่อ</h3>
      {d.order.chatClosed ? (
        <p className="mt-0.5 text-sm text-ink-2">แชตของออเดอร์นี้ปิดอยู่ จึงไม่แสดงช่องทางติดต่อ</p>
      ) : !c ? (
        <p className="mt-0.5 text-sm text-ink-2">เปิดให้หลังชำระเงิน ก่อนหน้านั้นคุยในแชตของออเดอร์</p>
      ) : (
        <>
          {isBuyer && ways.length > 0 && (
            <dl className="mt-1">
              {ways.map(([k, v]) => (
                <div key={k} className="flex gap-3 py-0.5 text-base">
                  <dt className="w-12 shrink-0 text-sm leading-[1.7] text-ink-2">{k}</dt>
                  <dd className="min-w-0 break-all font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-1 text-sm text-ink-2">คุยกันนอกหน้านี้ได้ แต่ส่งงานและขอแก้ที่นี่ Safe Pay จะได้คุ้มครองทั้งสองฝ่าย</p>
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
    <li className="py-4 last:pb-0">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <b className="text-base font-medium">{x.kind === "draft" ? "ร่างคลิป" : "โพสต์จริง"}</b>
        <span className="tnum text-sm text-ink-2">{thDate(x.at, true)}</span>
      </p>
      {isStoredVideo(src) && (
        <video
          src={`${src}#t=0.001`}
          controls
          playsInline
          preload="metadata"
          // the address runs out after a while: pick up the newest one
          onError={() => src !== x.link && setSrc(x.link)}
          className="mt-2 aspect-[9/16] max-h-[420px] rounded-2xl bg-n-800 print:hidden"
        />
      )}
      {review ? (
        <Link href={x.link} className={LINK}>
          เปิดห้องตรวจ <ExternalLink size={14} aria-hidden />
        </Link>
      ) : (
        <a href={x.link} target="_blank" rel="noreferrer noopener nofollow" className={LINK}>
          {isStoredFile(x.link) ? "เปิดไฟล์ที่แนบ" : x.link} <ExternalLink size={14} className="shrink-0" aria-hidden />
        </a>
      )}
      {x.note && <p className="max-w-[68ch] whitespace-pre-line text-base text-ink-2">{x.note}</p>}
    </li>
  );
}
const LINK = "inline-flex min-h-11 items-center gap-1.5 break-all text-base text-sky-deep hover:text-ink hover:underline";

const BY: Record<OrderParty, string> = { buyer: "แบรนด์", creator: "ครีเอเตอร์", system: "ระบบ" };

function History({ d }: { d: RoomData }) {
  return (
    <details className="mt-3 border-t border-line-2 pt-2 print:hidden">
      <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">ประวัติ</summary>
      <ol className="mt-1 space-y-2.5 pb-1">
        {[...d.order.events].reverse().map((e, i) => (
          <li key={i} className="break-words text-sm">
            <span className="font-medium">{ORDER_STATUS[e.status].label}</span>{" "}
            <span className="text-ink-2">
              โดย{BY[e.by]} {e.note}
            </span>
            <span className="tnum block text-ink-2">{thDate(e.at, true)}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/* ---------------- chat ---------------- */

const EVENT_ICON: Record<OrderStatus, DuoName> = {
  awaiting_payment: "receipt",
  in_progress: "shield",
  draft_submitted: "video",
  revision_requested: "pen",
  draft_approved: "chatCheck",
  posted: "send",
  completed: "wallet",
  cancelled: "receipt",
  disputed: "megaphone",
  refunded: "wallet",
};
type Line = { at: string; m: OrderMessage; e?: undefined } | { at: string; e: OrderEvent; m?: undefined };

/** what was said and what was done, in the order it happened. While older messages are not read yet, what was done before the oldest one on screen waits for them (it is all in the history) */
function timeline(o: RoomData["order"], chat: ChatPages): Line[] {
  const from = chat.older && chat.messages.length ? Date.parse(chat.messages[0].at) : 0;
  const lines: Line[] = [...o.events.filter((e) => Date.parse(e.at) >= from).map((e): Line => ({ at: e.at, e })), ...chat.messages.map((m): Line => ({ at: m.at, m }))];
  return lines.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function Chat({ d, canCreator, onChange, onBlocked }: { d: RoomData; canCreator: boolean; onChange: (d: RoomData) => void; onBlocked: () => void }) {
  const o = d.order;
  const [text, setText] = useState("");
  const [asCreator, setAsCreator] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** how far the reader was from the end when older messages were about to come in above */
  const hold = useRef<number | null>(null);
  const playing = asCreator && d.actingAsDemoCreator;
  const me: OrderParty = d.party === "creator" || playing ? "creator" : "buyer";
  const [chat, setChat] = useState(() => withNewest(null, o.messages, d.messagesPage));
  const [seen, setSeen] = useState(d);
  if (seen !== d) {
    setSeen(d);
    setChat((c) => withNewest(c, o.messages, d.messagesPage));
  }
  const [back, setBack] = useState<{ busy: boolean; err: string | null }>({ busy: false, err: null });
  const readBack = async () => {
    if (!chat.older || back.busy) return;
    setBack({ busy: true, err: null });
    try {
      const page = await api<Paged<OrderMessage>>(`/v1/market/orders/${o.id}/messages?limit=${CHAT_PAGE}&cursor=${encodeURIComponent(chat.older)}`);
      const el = box.current;
      hold.current = el ? el.scrollHeight - el.scrollTop : null;
      setChat((c) => withOlder(c, page));
      setBack({ busy: false, err: null });
    } catch (e) {
      setBack({ busy: false, err: (e as Error).message });
    }
  };
  // keep the newest message in view without scrolling the page itself
  const newest = chat.messages.at(-1)?.id;
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [newest, o.events.length]);
  // older ones came in above: the line that was being read stays where it is
  const oldest = chat.messages[0]?.id;
  useLayoutEffect(() => {
    const el = box.current;
    if (el && hold.current !== null) el.scrollTop = el.scrollHeight - hold.current;
    hold.current = null;
  }, [oldest]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      onChange(await api<RoomData>(roomPath(o.id, "/messages"), { body: { text: text.trim(), as: playing ? "creator" : undefined } }));
      setText("");
    } catch (er) {
      setErr(`ส่งข้อความไม่สำเร็จ ${(er as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  const other = me === "buyer" ? o.creatorName : o.buyerName;
  // whoever really is on the other side, also while the buyer plays a sample creator's part
  const them = d.party === "creator" ? { id: o.buyerId, name: o.buyerName } : { id: o.creatorId, name: o.creatorName };
  const person = d.actingAsDemoCreator ? undefined : them;
  return (
    <Card aria-labelledby="chat-h" className="!p-0 print:hidden">
      <div className="flex items-center gap-3 border-b border-line-2 px-4.5 py-3.5 sm:px-6">
        <Face name={other} size={44} image={me === "buyer" ? d.creator?.avatar : undefined} />
        <div className="min-w-0 flex-1">
          <h2 id="chat-h" className="truncate text-lg font-semibold">
            <span className="sr-only">แชต </span>
            {other}
          </h2>
          <p className="text-sm text-ink-2">{me === "buyer" ? BY.creator : BY.buyer}</p>
        </div>
        {d.party && (
          <SafetyMenu
            className="-mr-2"
            report={{ target: "user", id: them.id, orderId: o.id, name: them.name }}
            reportLabel={`รายงาน ${them.name}`}
            person={o.blockId ? undefined : person}
            onBlocked={onBlocked}
          />
        )}
      </div>

      <div ref={box} role="log" aria-label="ข้อความในออเดอร์" tabIndex={0} className="max-h-[min(60dvh,36rem)] min-h-56 space-y-3 overflow-y-auto overscroll-contain px-4.5 py-4 sm:px-6 lg:min-h-96">
        {chat.older && (
          <div className="flex flex-col items-center gap-2 pb-1 text-center">
            {back.err && (
              <p role="alert" className="text-sm text-bad">
                โหลดข้อความก่อนหน้าไม่ได้ {back.err}
              </p>
            )}
            <Button variant="line" size="sm" aria-disabled={back.busy} onClick={() => void readBack()}>
              {back.busy ? "กำลังโหลด" : back.err ? "ลองอีกครั้ง" : "ดูข้อความก่อนหน้า"}
            </Button>
            <p className="tnum text-xs text-ink-2">
              แสดงอยู่ {chat.messages.length.toLocaleString("th-TH")} จาก {chat.total.toLocaleString("th-TH")} ข้อความ
            </p>
          </div>
        )}
        {timeline(o, chat).map((x, i) =>
          x.e ? (
            <Happened key={`e${x.at}${x.e.status}${i}`} e={x.e} o={o} />
          ) : x.m.from === "system" ? (
            <p key={x.m.id} className="mx-auto max-w-[90%] text-center text-sm text-ink-2">
              {x.m.text.replaceAll(" · ", ", ")}
            </p>
          ) : (
            <div key={x.m.id} className={cn("flex flex-col", x.m.from === me ? "items-end" : "items-start")}>
              <p className={cn("max-w-[82%] whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-base", x.m.removedAt ? "bg-n-100 text-ink-2" : x.m.from === me ? "bg-ink text-white" : "bg-n-100 text-ink", x.m.from === me ? "rounded-br-md" : "rounded-bl-md")}>{x.m.text}</p>
              {x.m.removedAt && <p className="mt-1 max-w-[82%] px-1 text-xs text-bad">{REMOVED_NOTES.message}</p>}
              <div className="mt-1 flex items-center gap-1 px-1 text-xs text-ink-2">
                <span>
                  {x.m.from === "buyer" ? o.buyerName : o.creatorName} <span className="tnum ml-1">{thDate(x.m.at, true)}</span>
                </span>
                {x.m.from !== d.party && !d.actingAsDemoCreator && !x.m.removedAt && (
                  <ReportButton what={{ target: "message", id: x.m.id, orderId: o.id, name: x.m.text }} person={person} label="รายงานข้อความนี้" onBlocked={onBlocked} className="-my-1.5" />
                )}
              </div>
            </div>
          ),
        )}
        {!o.chatClosed && !chat.older && chat.messages.every((m) => m.from === "system") && <p className="py-2 text-center text-sm text-ink-2">ยังไม่มีข้อความ ทักไปคุยรายละเอียดได้เลย</p>}
      </div>

      {o.chatClosed ? (
        <ClosedChat o={o} other={other} onOpen={onBlocked} />
      ) : (
        <div className="px-3 pb-3 sm:px-4 sm:pb-4">
          <Problem className="mb-2">{err}</Problem>
          <form onSubmit={send} className="flex items-center gap-2 rounded-full bg-n-100 p-1.5 pl-5 focus-within:shadow-[inset_0_0_0_2px_var(--ink)]">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1000}
              placeholder={o.contactUnlocked ? "พิมพ์ข้อความ" : "พิมพ์ข้อความ เบอร์และ LINE แลกได้หลังชำระเงิน"}
              className="h-11 min-w-0 flex-1 text-ellipsis bg-transparent text-base outline-none placeholder:text-muted"
              aria-label="ข้อความ"
            />
            <button type="submit" disabled={busy || !text.trim()} aria-label="ส่งข้อความ" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white transition-opacity disabled:bg-n-300">
              <ArrowUp size={19} aria-hidden />
            </button>
          </form>
          {d.actingAsDemoCreator && canCreator && (
            <div className="mt-2 px-2 text-sm">
              <Switch checked={asCreator} onChange={setAsCreator} label="ตอบในนามครีเอเตอร์ตัวอย่าง" />
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/** one side blocked the other. Only the one who did is told so; the work of the order goes on */
function ClosedChat({ o, other, onOpen }: { o: RoomData["order"]; other: string; onOpen: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const unblock = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/v1/safety/blocks/${o.blockId}`, { method: "DELETE" });
      onOpen();
    } catch (e) {
      setErr(`เลิกบล็อกไม่สำเร็จ ${(e as Error).message}`);
      setBusy(false);
    }
  };
  return (
    <div className="border-t border-line-2 px-4.5 py-4 sm:px-6">
      <p className="text-base font-medium">{o.blockId ? `คุณบล็อก ${other} ไว้` : "แชตนี้ปิดแล้ว"}</p>
      <p className="mt-0.5 text-sm text-ink-2">
        {o.blockId ? "ทั้งสองฝ่ายส่งข้อความหากันไม่ได้" : "ส่งข้อความในออเดอร์นี้ไม่ได้"} งานที่จ่ายเงินแล้วยังส่ง ตรวจ และแจ้งปัญหาได้ตามเดิม
      </p>
      <Problem className="mt-3">{err}</Problem>
      {o.blockId && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="line" size="sm" onClick={() => void unblock()} disabled={busy}>
            {busy ? "กำลังเลิกบล็อก…" : "เลิกบล็อก"}
          </Button>
          <ButtonLink href={BLOCKED_HREF} variant="quiet" size="sm">
            ดูคนที่บล็อกไว้
          </ButtonLink>
        </div>
      )}
    </div>
  );
}

/** one thing that happened to the order, told inside the conversation */
function Happened({ e, o }: { e: OrderEvent; o: RoomData["order"] }) {
  const sent = o.deliveries.find((x) => x.at === e.at);
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-n-50 px-4 py-3 shadow-[inset_0_0_0_1px_var(--line-2)]">
      <Duo name={EVENT_ICON[e.status]} size={22} className="mt-0.5" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <b className="text-[0.9375rem] font-medium">{ORDER_STATUS[e.status].label}</b>
          <span className="tnum text-xs text-ink-2">{thDate(e.at, true)}</span>
        </p>
        {e.note && <p className="whitespace-pre-line break-words text-ink-2">{e.note}</p>}
        {sent &&
          (sent.link.startsWith("/") ? (
            <Link href={sent.link} className="inline-flex min-h-9 items-center text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
              เปิดห้องตรวจ
            </Link>
          ) : (
            <a href={sent.link} target="_blank" rel="noreferrer noopener nofollow" className="inline-flex min-h-9 items-center text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
              {sent.kind === "draft" ? "เปิดดูร่าง" : "เปิดโพสต์"}
            </a>
          ))}
      </div>
    </div>
  );
}

"use client";

/**
 * /hub/deals: work that came to the creator. Campaign invitations first (they wait for an answer),
 * then the orders in progress, then the links the creator made for clients of their own.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CampaignInvite, DealInvite, Order } from "@/lib/api/types";
import { CAMPAIGN_MEMBER_STATUS, FEES, orderNet, PLATFORMS } from "@/lib/api/types";
import { JOB_GOAL, ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Mark, type MarkKind } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty, Field, NumberInput, areaClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { DealForm, dealMessage, dealUrl } from "./DealForm";
import { adRights, BriefFacts, Confirm, CopyButton, needsSpark, THREE_HOOKS_LABEL } from "./shared";

export function HubDeals() {
  const userId = useSession((s) => s.user?.id);
  const invites = useApi<{ items: CampaignInvite[] }>("/v1/hub/invites", [userId]);
  const orders = useApi<{ items: Order[] }>("/v1/market/orders", [userId]);
  const deals = useApi<{ items: DealInvite[] }>("/v1/market/deals", [userId]);
  const [making, setMaking] = useState(false);

  // the same account can also hire other creators; those orders live under /employer
  const mine = orders.data?.items.filter((o) => o.buyerId !== userId) ?? null;
  const active = mine?.filter((o) => !["completed", "cancelled", "refunded"].includes(o.status)) ?? null;
  const finished = mine?.filter((o) => ["completed", "refunded"].includes(o.status)) ?? [];
  const asks = invites.data?.items.filter((i) => !i.orderId) ?? null;

  return (
    <Page>
      <PageHead
        title="งานที่แบรนด์ส่งมา"
        sub="ตอบคำชวน ดูงานที่กำลังทำ และส่งลิงก์ให้ลูกค้าที่คุณหามาเอง"
        action={
          <Button onClick={() => setMaking(true)}>
            <Plus size={17} aria-hidden /> สร้างลิงก์ให้ลูกค้า
          </Button>
        }
      />

      <div className="mt-8 grid gap-10">
        <Section id="asks" title="คำชวนจากแบรนด์" count={asks?.filter((i) => i.status === "invited").length} slot={invites} rows={2}>
          {asks && asks.length > 0 ? (
            <ul className="grid gap-3">
              {asks.map((i) => (
                <Invite
                  key={i.id}
                  i={i}
                  onAnswered={(status, price) => invites.data && invites.setData({ items: invites.data.items.map((x) => (x.id === i.id ? { ...x, status, price } : x)) })}
                />
              ))}
            </ul>
          ) : (
            <Empty title="ยังไม่มีคำชวน" action={<ButtonLink href="/jobs" variant="line">ดูงานที่เปิดรับ</ButtonLink>}>
              แบรนด์ชวนจากโปรไฟล์ของคุณ ระหว่างนี้ยื่นข้อเสนอในประกาศที่เปิดรับอยู่ได้
            </Empty>
          )}
        </Section>

        <Section id="active" title="งานที่กำลังทำ" count={active?.length} slot={orders} rows={2}>
          {active && active.length > 0 ? (
            <ul className="divide-y divide-line-2 rounded-[16px] border border-line bg-white">
              {active.map((o) => (
                <OrderRow key={o.id} o={o} />
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-ink-2">ตอนนี้ไม่มีงานค้าง</p>
          )}
          {finished.length > 0 && (
            <details className="mt-3">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-ink-2 hover:text-ink">งานที่จบแล้ว {finished.length}</summary>
              <ul className="mt-1 divide-y divide-line-2 rounded-[16px] border border-line bg-white">
                {finished.map((o) => (
                  <OrderRow key={o.id} o={o} />
                ))}
              </ul>
            </details>
          )}
        </Section>

        <Section id="links" title="ลิงก์งานของลูกค้าที่คุณหามาเอง" slot={deals} rows={2}>
          <p className="-mt-1 mb-3 max-w-[62ch] text-[14.5px] text-ink-2">
            ลูกค้าจ่ายเข้า Safe Pay ก่อนคุณเริ่มงาน หักค่าบริการ {FEES.byocPct}% ลูกค้าไม่เสียค่าบริการเพิ่ม ถ้าเคยจ้างกันบน Edity มาก่อน คิดค่าบริการตามปกติ
          </p>
          {deals.data && deals.data.items.length > 0 ? (
            <ul className="divide-y divide-line-2 rounded-[16px] border border-line bg-white">
              {deals.data.items.map((d) => (
                <DealRow key={d.id} d={d} onChange={(x) => deals.data && deals.setData({ items: deals.data.items.map((y) => (y.id === x.id ? x : y)) })} />
              ))}
            </ul>
          ) : (
            <Empty title="ยังไม่มีลิงก์" action={<Button variant="line" onClick={() => setMaking(true)}>สร้างลิงก์แรก</Button>}>
              ตกลงราคากับลูกค้าใน LINE หรือ DM แล้ว สร้างลิงก์ให้เขากดรับและจ่ายได้เลย
            </Empty>
          )}
        </Section>
      </div>

      {making && <DealForm onClose={() => setMaking(false)} onCreated={(d) => deals.setData({ items: [d, ...(deals.data?.items ?? [])] })} />}
    </Page>
  );
}

/** a heading and whatever its request came back with: rows, an error with a retry, or a skeleton */
function Section({ id, title, count, slot, rows, children }: { id: string; title: string; count?: number; slot: { data: unknown; error: string | null; reload: () => void }; rows: number; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="text-[1.15rem] font-bold leading-tight">
        {title} {!!count && <span className="tnum font-normal text-ink-2">{count}</span>}
      </h2>
      <div className="mt-3">
        {slot.data ? (
          children
        ) : slot.error ? (
          <Empty
            title="โหลดส่วนนี้ไม่ได้"
            action={
              <Button variant="line" onClick={slot.reload}>
                ลองอีกครั้ง
              </Button>
            }
          >
            {slot.error}
          </Empty>
        ) : (
          <ListSkeleton rows={rows} />
        )}
      </div>
    </section>
  );
}

/* ---------------- invitations ---------------- */

function Invite({ i, onAnswered }: { i: CampaignInvite; onAnswered: (status: CampaignInvite["status"], price?: number) => void }) {
  const c = i.campaign;
  const [asking, setAsking] = useState<"yes" | "no" | null>(null);
  const waiting = i.status === "invited";
  const facts = [
    JOB_GOAL[c.goal].label,
    c.platforms.map((p) => PLATFORMS[p]).join(", "),
    `ส่งร่างใน ${c.days} วัน`,
    c.sendsProduct && "แบรนด์ส่งสินค้าให้",
    c.sparkAdsDays > 0 && adRights(c.sparkAdsDays),
    c.threeHooks && THREE_HOOKS_LABEL,
    c.editableHandoff && "ขอไฟล์โปรเจกต์",
  ].filter(Boolean) as string[];
  return (
    <li className="rounded-[16px] border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <div className="min-w-0 flex-1 basis-[260px]">
          <p className="text-[13.5px] text-ink-2">
            {c.brandName} ชวนเมื่อ {thDate(i.createdAt)}
          </p>
          <h3 className="mt-0.5 break-words text-[16.5px] font-semibold leading-snug">{c.title}</h3>
          {c.productName && <p className="mt-0.5 text-[14.5px]">สินค้า: {c.productName}</p>}
        </div>
        {(i.price ?? c.budgetPerCreator) > 0 && (
          <p className="sm:text-right">
            <span className="tnum block text-[1.15rem] font-bold leading-tight">{baht(i.price ?? c.budgetPerCreator)}</span>
            <span className="text-[13px] text-ink-2">{i.fixedPrice ? "แบรนด์จ่ายไว้แล้ว" : i.price ? "ราคาที่คุณเสนอ" : "งบต่อคน"}</span>
          </p>
        )}
      </div>
      {i.note && <p className="mt-3 whitespace-pre-line rounded-[12px] bg-n-50 px-3.5 py-2.5 text-[14.5px]">{i.note}</p>}
      <p className="mt-3 text-[14px] text-ink-2">{facts.join(" · ")}</p>
      {(c.details || c.evergreen || c.threeHooks || c.agreementText) && (
        <details className="mt-1 text-[14.5px]">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-sky-deep">อ่านรายละเอียดงาน</summary>
          <BriefFacts details={c.brief} evergreen={c.evergreen} threeHooks={c.threeHooks} className="mt-1" />
          {c.agreementText && (
            <>
              <p className="mt-3 font-semibold">ข้อตกลงเพิ่มเติมจากแบรนด์</p>
              <p className="mt-1 whitespace-pre-line break-words leading-relaxed">{c.agreementText}</p>
            </>
          )}
        </details>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {waiting ? (
          <>
            <Button onClick={() => setAsking("yes")}>สนใจรับงาน</Button>
            <Button variant="quiet" onClick={() => setAsking("no")}>
              ไม่สะดวก
            </Button>
          </>
        ) : (
          <>
            <p className="flex items-center gap-2 text-[14.5px]">
              <Mark kind={i.status === "declined" ? "strike" : "wait"} className={cn("h-4 w-4", i.status === "declined" && "text-n-500")} />
              {i.status === "applied" ? "ตอบรับแล้ว รอแบรนด์ตกลงจ้าง" : CAMPAIGN_MEMBER_STATUS[i.status]}
            </p>
            {i.status === "applied" && (
              <Button variant="quiet" size="sm" className="h-10" onClick={() => setAsking("no")}>
                เปลี่ยนใจ ไม่รับ
              </Button>
            )}
            {i.status === "declined" && (
              <Button variant="quiet" size="sm" className="h-10" onClick={() => setAsking("yes")}>
                เปลี่ยนใจ สนใจรับ
              </Button>
            )}
          </>
        )}
      </div>
      {asking && (
        <Answer
          i={i}
          accept={asking === "yes"}
          onClose={() => setAsking(null)}
          onDone={(s, price) => {
            setAsking(null);
            onAnswered(s, price);
          }}
        />
      )}
    </li>
  );
}

function Answer({ i, accept, onClose, onDone }: { i: CampaignInvite; accept: boolean; onClose: () => void; onDone: (s: CampaignInvite["status"], price?: number) => void }) {
  const pro = useSession((s) => s.user?.plan === "pro");
  const c = i.campaign;
  const [price, setPrice] = useState(String(i.price ?? (c.budgetPerCreator || "")));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = Number(price) || 0;
  const pct = pro ? FEES.creatorProPct : FEES.creatorPct;
  const net = p - Math.round((p * pct) / 100) + (c.editableHandoff ? FEES.editableHandoffCreatorThb : 0);
  const barter = c.goal === "barter" && p === 0;
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ status: CampaignInvite["status"]; price?: number }>(`/v1/hub/invites/${i.id}`, { body: { accept, ...(accept && p > 0 ? { price: p } : {}), message: message.trim() } });
      onDone(r.status, r.price);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={accept ? "ตอบรับคำชวน" : "ตอบว่าไม่สะดวก"}
      sub={accept ? `${c.brandName}: ${c.title}` : "บอกเหตุผลสั้น ๆ ได้ แบรนด์จะได้ชวนใหม่คราวหน้า"}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังก่อน
          </Button>
          <Button onClick={() => void send()} disabled={busy || (accept && !barter && p < 100)}>
            {busy ? "กำลังส่ง…" : accept ? "ส่งให้แบรนด์" : "ตอบแบรนด์"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {accept && (
          <div>
            {i.fixedPrice ? (
              <p className="text-[15px]">
                ค่าจ้าง <b className="tnum font-semibold">{baht(c.budgetPerCreator)}</b> แบรนด์จ่ายไว้ล่วงหน้าแล้ว
              </p>
            ) : (
            <Field label="ราคาของคุณ" hint={c.budgetPerCreator > 0 ? `แบรนด์ตั้งงบไว้ ${baht(c.budgetPerCreator)} ต่อคน เสนอต่างจากนี้ได้` : undefined} error={!barter && price !== "" && p < 100 ? "ราคาอย่างน้อย ฿100" : null}>
              <NumberInput value={price} onChange={setPrice} suffix="บาท" placeholder="0" />
            </Field>
            )}
            {p >= 100 && (
              <p className="mt-2 text-[14px] text-ink-2">
                คุณจะได้รับ <b className="tnum font-semibold text-ink">{baht(net)}</b> หลังหักค่าบริการ {pct}%
                {c.editableHandoff && ` รวมค่าไฟล์โปรเจกต์ ${baht(FEES.editableHandoffCreatorThb)}`}
              </p>
            )}
          </div>
        )}
        <Field label="ข้อความถึงแบรนด์" optional>
          <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 1000))} rows={4} placeholder={accept ? "จะเปิดคลิปแบบไหน ถ่ายได้ช่วงไหน" : ""} className={areaClass} />
        </Field>
        {accept && <p className="text-[14px] text-ink-2">ยังไม่ใช่การเริ่มงาน แบรนด์ตกลงจ้างและเงินเข้า Safe Pay แล้วงานจะขึ้นใน “งานที่กำลังทำ”</p>}
        <Problem>{err}</Problem>
      </div>
    </Modal>
  );
}

/* ---------------- orders ---------------- */

/** what the creator does next; `mine` = the order is waiting for them */
function creatorNext(o: Order): { mine?: boolean; text: string } {
  switch (o.status) {
    case "awaiting_payment":
      return { text: "รอแบรนด์ชำระเงิน ยังไม่ต้องเริ่มทำ" };
    case "in_progress":
      if (o.termsText && !o.creatorAgreedAt) return { mine: true, text: "อ่านข้อตกลงแล้วกดตกลงก่อนเริ่มงาน" };
      if (o.sendsProduct && !o.productReceivedAt) return o.trackingNo ? { mine: true, text: "ได้รับสินค้าแล้วกดยืนยัน กำหนดส่งจะเริ่มนับ" } : { text: "รอแบรนด์ส่งสินค้า" };
      return { mine: true, text: `ทำคลิปแล้วส่งให้ตรวจ${o.dueAt ? ` ภายใน ${thDate(o.dueAt)}` : ""}` };
    case "revision_requested":
      return { mine: true, text: "แบรนด์ขอแก้ แก้แล้วส่งใหม่" };
    case "draft_submitted":
      return { text: "ส่งร่างแล้ว รอแบรนด์ตรวจ" };
    case "draft_approved":
      return { mine: true, text: "ร่างผ่านแล้ว ลงโพสต์แล้วส่งลิงก์" };
    case "posted":
      return needsSpark(o) && !o.sparkCode ? { mine: true, text: "ส่งรหัสโฆษณา TikTok ให้แบรนด์" } : { text: "รอแบรนด์ยืนยันโพสต์ แล้วเงินจะถูกปล่อย" };
    case "completed":
      if (needsSpark(o) && !o.sparkCode) return { mine: true, text: "งานจบแล้ว เหลือส่งรหัสโฆษณาให้แบรนด์" };
      if (o.editableHandoff && !o.hasProject) return { mine: true, text: "งานจบแล้ว เหลือแนบไฟล์โปรเจกต์" };
      return { text: "งานจบแล้ว" };
    default:
      return { text: ORDER_STATUS[o.status].hint || ORDER_STATUS[o.status].label };
  }
}

function OrderRow({ o }: { o: Order }) {
  const st = ORDER_STATUS[o.status];
  const next = creatorNext(o);
  const net = orderNet(o);
  return (
    <li>
      <Link href={`/orders/${o.id}`} className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 py-4 transition-colors hover:bg-n-50 sm:grid-cols-[20px_minmax(0,1fr)_auto] sm:px-5">
        <Mark kind={next.mine ? "now" : st.mark === "now" ? "wait" : st.mark} className={cn("mt-0.5", st.mark === "tick" && !next.mine && "text-good")} />
        <span className="min-w-0">
          <span className="block break-words text-[15.5px] font-semibold leading-snug">{o.title}</span>
          <span className="mt-0.5 block text-[13.5px] text-ink-2">
            {o.buyerName} · {st.label}
          </span>
          <span className={cn("mt-1 block text-[14.5px]", next.mine ? "font-medium text-ink" : "text-ink-2")}>{next.text}</span>
        </span>
        <span className="col-start-2 text-[13.5px] text-ink-2 sm:col-start-3 sm:text-right">
          <span className="tnum text-[15.5px] font-semibold text-ink">{baht(net)}</span>
          <span className="sm:block"> คุณได้รับ</span>
        </span>
      </Link>
    </li>
  );
}

/* ---------------- deal links ---------------- */

function DealRow({ d, onChange }: { d: DealInvite; onChange: (d: DealInvite) => void }) {
  const [now] = useState(() => Date.now());
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const expired = d.status === "cancelled" && Date.parse(d.expiresAt) < now;
  const state: { kind: MarkKind; text: string } =
    d.status === "accepted"
      ? { kind: "tick", text: "ลูกค้ากดรับแล้ว" }
      : d.status === "open"
        ? { kind: "wait", text: `รอลูกค้ากดรับ ลิงก์ใช้ได้ถึง ${thDate(d.expiresAt)}` }
        : { kind: "strike", text: expired ? "ลิงก์หมดอายุแล้ว" : "ยกเลิกแล้ว" };
  const cancel = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ deal: DealInvite }>(`/v1/market/deals/${d.id}/cancel`, { method: "POST" });
      setAsking(false);
      onChange(r.deal);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-4 py-4 sm:px-5">
      <div className="min-w-0 flex-1 basis-[240px]">
        <p className={cn("break-words text-[15.5px] font-semibold leading-snug", d.status === "cancelled" && "text-ink-2")}>{d.title}</p>
        <p className="mt-0.5 text-[13.5px] text-ink-2">
          {d.clientName && `${d.clientName} · `}
          <span className="tnum">{baht(d.price)}</span>
        </p>
        <p className="mt-1 flex items-center gap-2 text-[14px]">
          <Mark kind={state.kind} className={cn("h-4 w-4", state.kind === "tick" && "text-good", state.kind === "strike" && "text-n-500")} />
          {state.text}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {d.status === "open" && (
          <>
            <CopyButton text={dealUrl(d.token)} label="คัดลอกลิงก์" className="h-10" />
            <CopyButton text={dealMessage(d)} label="พร้อมข้อความ" className="h-10" />
            <Button variant="quiet" size="sm" className="h-10" onClick={() => setAsking(true)}>
              ยกเลิก
            </Button>
          </>
        )}
        {d.status === "accepted" && d.orderId && (
          <ButtonLink href={`/orders/${d.orderId}`} variant="line" size="sm" className="h-10">
            เปิดงาน
          </ButtonLink>
        )}
      </div>
      {asking && (
        <Confirm title="ยกเลิกลิงก์นี้" yes="ยกเลิกลิงก์" danger busy={busy} error={err} onYes={() => void cancel()} onClose={() => setAsking(false)}>
          ลูกค้าที่เปิดลิงก์นี้จะกดรับไม่ได้อีก และเปิดกลับมาใช้ใหม่ไม่ได้ ถ้าจะแก้ราคาหรือรายละเอียด ให้ยกเลิกแล้วสร้างลิงก์ใหม่
        </Confirm>
      )}
    </li>
  );
}

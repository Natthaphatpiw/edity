"use client";

/**
 * /hub/deals: work that came to the creator. Campaign invitations first (they wait for an answer),
 * then the orders in progress, then the links the creator made for clients of their own.
 */
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/api/client";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { CampaignInvite, DealInvite, Order } from "@/lib/api/types";
import { CAMPAIGN_MEMBER_STATUS, FEES, orderNet, PLATFORMS } from "@/lib/api/types";
import { JOB_GOAL, ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Mark, type MarkKind } from "@/components/ui/Marks";
import { Empty, Field, NumberInput, areaClass, focusFirstInvalid } from "@/components/workspace/form";
import { Confirm, Modal, Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/ui/PageHead";
import { Face, listRow } from "@/components/market/Cover";
import { DealForm, dealMessage, dealUrl } from "./DealForm";
import { adRights, BriefFacts, isStuck, needsSpark, stuckText, THREE_HOOKS_LABEL } from "./shared";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { CopyButton } from "@/components/ui/CopyButton";
import { useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";

export function HubDeals() {
  const userId = useSession((s) => s.user?.id);
  const invites = usePages<CampaignInvite, { waiting: number }>("/v1/hub/invites?unhired=1", [userId], 10);
  // the same account can also hire other creators; those orders live under /employer
  const active = usePages<Order>("/v1/market/orders?side=creator&state=open", [userId], 20);
  const finished = usePages<Order>("/v1/market/orders?side=creator&state=finished", [userId], 20);
  const deals = usePages<DealInvite>("/v1/market/deals", [userId], 10);
  const [making, setMaking] = useState(false);

  const asks = invites.data?.items ?? null;
  const waiting = invites.data?.waiting ?? 0;

  return (
    <Page>
      <PageHead
        title="งานที่แบรนด์ส่งมา"
        sub="ตอบคำชวน ดูงานที่กำลังทำ และส่งลิงก์ให้ลูกค้าที่คุณหามาเอง"
        action={
          // an invitation that waits for an answer is the main thing here
          <Button variant={waiting ? "line" : "ink"} onClick={() => setMaking(true)}>
            <Plus size={17} aria-hidden /> สร้างลิงก์ให้ลูกค้า
          </Button>
        }
      />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-6 md:gap-5 lg:grid-cols-[minmax(0,1fr)_372px]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
          <section aria-labelledby="asks-h">
            <Slot slot={invites} head={<CardHead id="asks-h" title={<Counted n={waiting}>คำชวนจากแบรนด์</Counted>} />} rows={2}>
              {asks && asks.length > 0 ? (
                <>
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
                    {asks.map((i, n) => (
                      <Invite
                        key={i.id}
                        i={i}
                        head={n === 0 && <CardHead id="asks-h" title={<Counted n={waiting}>คำชวนจากแบรนด์</Counted>} className="mb-4" />}
                        onAnswered={(status, price) =>
                          invites.setData((d) => ({
                            ...d,
                            waiting: i.status === "invited" ? Math.max(0, d.waiting - 1) : d.waiting,
                            items: d.items.map((x) => (x.id === i.id ? { ...x, status, price } : x)),
                          }))
                        }
                      />
                    ))}
                  </ul>
                  <LoadMore more={invites.more} unit="คำชวน" />
                </>
              ) : (
                <Card as="div">
                  <CardHead id="asks-h" title="คำชวนจากแบรนด์" />
                  <Empty
                    plain
                    icon="deal"
                    title="ยังไม่มีคำชวน"
                    action={
                      <ButtonLink href="/jobs" variant="line">
                        ดูงานที่เปิดรับ
                      </ButtonLink>
                    }
                  >
                    แบรนด์ชวนจากโปรไฟล์ของคุณ ระหว่างนี้ยื่นข้อเสนอในประกาศที่เปิดรับอยู่ได้
                  </Empty>
                </Card>
              )}
            </Slot>
          </section>

          <section aria-labelledby="active-h">
            <Slot slot={active} head={<CardHead id="active-h" title="งานที่กำลังทำ" />} rows={3}>
              <Card as="div" className="!pb-2">
                <CardHead id="active-h" title={<Counted n={active.data?.total}>งานที่กำลังทำ</Counted>} />
                {active.data && active.data.items.length > 0 ? (
                  <>
                    <ul className="mt-1.5 divide-y divide-line-2">
                      {active.data.items.map((o) => (
                        <OrderRow key={o.id} o={o} />
                      ))}
                    </ul>
                    <LoadMore more={active.more} unit="งาน" className="mb-4 mt-3" />
                  </>
                ) : (
                  <p className="mt-1 pb-3 text-base text-ink-2">ตอนนี้ไม่มีงานค้าง</p>
                )}
                {finished.error && (
                  <p role="alert" className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line-2 py-2 text-sm text-bad">
                    โหลดงานที่จบแล้วไม่ได้ {finished.error}
                    <Button variant="line" size="sm" onClick={finished.reload}>
                      ลองอีกครั้ง
                    </Button>
                  </p>
                )}
                {finished.data && finished.data.items.length > 0 && (
                  <details className="border-t border-line-2">
                    <summary className="flex min-h-14 cursor-pointer items-center text-base font-medium text-ink-2 hover:text-ink">งานที่จบแล้ว {finished.data.total}</summary>
                    <ul className="divide-y divide-line-2 border-t border-line-2">
                      {finished.data.items.map((o) => (
                        <OrderRow key={o.id} o={o} />
                      ))}
                    </ul>
                    <LoadMore more={finished.more} unit="งาน" className="mb-4 mt-3" />
                  </details>
                )}
              </Card>
            </Slot>
          </section>
        </div>

        <section aria-labelledby="links-h" className="min-w-0">
          <Slot slot={deals} head={<CardHead id="links-h" title="ลิงก์งานของลูกค้าที่คุณหามาเอง" />} rows={2}>
            <Card as="div">
              <CardHead id="links-h" title={<Counted n={deals.data?.total}>ลิงก์งานของลูกค้าที่คุณหามาเอง</Counted>} />
              <p className="mt-1 max-w-[62ch] text-sm text-ink-2">
                ลูกค้าจ่ายเข้า Safe Pay ก่อนคุณเริ่มงาน หักค่าบริการ {FEES.byocPct}% ลูกค้าไม่เสียค่าบริการเพิ่ม ถ้าเคยจ้างกันบน Edity มาก่อน คิดค่าบริการตามปกติ
              </p>
              {deals.data && deals.data.items.length > 0 ? (
                <>
                  <ul className="mt-2 divide-y divide-line-2">
                    {deals.data.items.map((d) => (
                      <DealRow key={d.id} d={d} onChange={(x) => deals.setItems((items) => items.map((y) => (y.id === x.id ? x : y)))} />
                    ))}
                  </ul>
                  <LoadMore more={deals.more} unit="ลิงก์" />
                </>
              ) : (
                <Empty
                  plain
                  icon="link"
                  title="ยังไม่มีลิงก์"
                  action={
                    <Button variant="line" onClick={() => setMaking(true)}>
                      สร้างลิงก์แรก
                    </Button>
                  }
                >
                  ตกลงราคากับลูกค้าใน LINE หรือ DM แล้ว สร้างลิงก์ให้เขากดรับและจ่ายได้เลย
                </Empty>
              )}
            </Card>
          </Slot>
        </section>
      </div>

      {making && <DealForm onClose={() => setMaking(false)} onCreated={(d) => (deals.data ? deals.setItems((items) => [d, ...items]) : deals.reload())} />}
    </Page>
  );
}

function Counted({ n, children }: { n?: number; children: ReactNode }) {
  return (
    <>
      {children} {!!n && <span className="tnum font-normal text-ink-2">{n}</span>}
    </>
  );
}

/** what its request came back with; until then (or when it failed) a card that carries the same heading */
function Slot({ slot, head, rows, children }: { slot: { data: unknown; error: string | null; reload: () => void }; head: ReactNode; rows: number; children: ReactNode }) {
  if (slot.data) return children;
  return (
    <Card as="div">
      {head}
      {slot.error ? (
        <Empty
          plain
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
    </Card>
  );
}

/* ---------------- invitations ---------------- */

function Invite({ i, head, onAnswered }: { i: CampaignInvite; head: ReactNode; onAnswered: (status: CampaignInvite["status"], price?: number) => void }) {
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
    <Card as="li">
      {head}
      <div className="flex items-start gap-3.5">
        <Face name={c.brandName} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-2">
            {c.brandName} ชวนเมื่อ {thDate(i.createdAt)}
          </p>
          <h3 className="break-words text-lg font-semibold">{c.title}</h3>
          {c.productName && <p className="text-sm">สินค้า: {c.productName}</p>}
        </div>
        {(i.price ?? c.budgetPerCreator) > 0 && (
          <p className="shrink-0 text-right">
            <span className="tnum block text-2xl font-semibold">{baht(i.price ?? c.budgetPerCreator)}</span>
            <span className="text-sm text-ink-2">{i.fixedPrice ? "แบรนด์จ่ายไว้แล้ว" : i.price ? "ราคาที่คุณเสนอ" : "งบต่อคน"}</span>
          </p>
        )}
      </div>
      {i.note && <p className="mt-3.5 w-fit max-w-full whitespace-pre-line break-words rounded-2xl rounded-tl-md bg-n-100 px-4 py-3 text-base">{i.note}</p>}
      <Facts className="mt-3.5 text-sm text-ink-2">{facts}</Facts>
      {(c.details || c.evergreen || c.threeHooks || c.agreementText) && (
        <details className="mt-1 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sky-deep">อ่านรายละเอียดงาน</summary>
          <BriefFacts details={c.brief} evergreen={c.evergreen} threeHooks={c.threeHooks} className="mt-1" />
          {c.agreementText && (
            <>
              <p className="mt-3 font-semibold">ข้อตกลงเพิ่มเติมจากแบรนด์</p>
              <p className="mt-1 whitespace-pre-line break-words">{c.agreementText}</p>
            </>
          )}
        </details>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {waiting ? (
          <>
            <Button onClick={() => setAsking("yes")}>สนใจรับงาน</Button>
            <Button variant="quiet" onClick={() => setAsking("no")}>
              ไม่สะดวก
            </Button>
          </>
        ) : (
          <>
            <p className="flex items-center gap-2 text-sm">
              <Mark kind={i.status === "declined" ? "strike" : "wait"} className={cn("size-4", i.status === "declined" && "text-n-500")} />
              {i.status === "applied" ? "ตอบรับแล้ว รอแบรนด์ตกลงจ้าง" : CAMPAIGN_MEMBER_STATUS[i.status]}
            </p>
            {i.status === "applied" && (
              <Button variant="quiet" size="sm" onClick={() => setAsking("no")}>
                เปลี่ยนใจ ไม่รับ
              </Button>
            )}
            {i.status === "declined" && (
              <Button variant="quiet" size="sm" onClick={() => setAsking("yes")}>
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
    </Card>
  );
}

function Answer({ i, accept, onClose, onDone }: { i: CampaignInvite; accept: boolean; onClose: () => void; onDone: (s: CampaignInvite["status"], price?: number) => void }) {
  const pro = useSession((s) => s.user?.plan === "pro");
  const c = i.campaign;
  const [price, setPrice] = useState(String(i.price ?? (c.budgetPerCreator || "")));
  const [message, setMessage] = useState("");
  const answer = useSubmit();
  const p = Number(price) || 0;
  const pct = pro ? FEES.creatorProPct : FEES.creatorPct;
  const net = p - Math.round((p * pct) / 100) + (c.editableHandoff ? FEES.editableHandoffCreatorThb : 0);
  const barter = c.goal === "barter" && p === 0;
  const checks = useChecks({ price: accept && !barter && p < 100 && "ราคาอย่างน้อย ฿100" });
  const body = useRef<HTMLDivElement>(null);
  const send = () => {
    checks.showAll();
    if (!checks.ok) return focusFirstInvalid(body.current);
    void answer.run(async () => {
      const r = await api<{ status: CampaignInvite["status"]; price?: number }>(`/v1/hub/invites/${i.id}`, { body: { accept, ...(accept && p > 0 ? { price: p } : {}), message: message.trim() } });
      onDone(r.status, r.price);
    }, "leave");
  };
  return (
    <Modal
      title={accept ? "ตอบรับคำชวน" : "ตอบว่าไม่สะดวก"}
      sub={accept ? `${c.brandName}: ${c.title}` : "บอกเหตุผลสั้น ๆ ได้ แบรนด์จะได้ชวนใหม่คราวหน้า"}
      onClose={onClose}
      busy={answer.busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={answer.busy}>
            ยังก่อน
          </Button>
          <Button onClick={send} {...answer.button}>
            {accept ? "ส่งให้แบรนด์" : "ตอบแบรนด์"}
          </Button>
        </>
      }
    >
      <div ref={body} className="grid grid-cols-1 gap-4">
        {accept && (
          <div>
            {i.fixedPrice ? (
              <p className="rounded-2xl bg-n-100 px-4 py-3 text-base">
                ค่าจ้าง <b className="tnum font-semibold">{baht(c.budgetPerCreator)}</b> แบรนด์จ่ายไว้ล่วงหน้าแล้ว
              </p>
            ) : (
              <Field label="ราคาของคุณ" hint={c.budgetPerCreator > 0 ? `แบรนด์ตั้งงบไว้ ${baht(c.budgetPerCreator)} ต่อคน เสนอต่างจากนี้ได้` : undefined} {...checks.field("price")}>
                <NumberInput {...checks.input("price")} value={price} onChange={setPrice} suffix="บาท" placeholder="0" />
              </Field>
            )}
            {p >= 100 && (
              <p className="mt-2 text-sm text-ink-2">
                คุณจะได้รับ <b className="tnum font-semibold text-ink">{baht(net)}</b> หลังหักค่าบริการ {pct}%
                {c.editableHandoff && ` รวมค่าไฟล์โปรเจกต์ ${baht(FEES.editableHandoffCreatorThb)}`}
              </p>
            )}
          </div>
        )}
        <Field label="ข้อความถึงแบรนด์" optional>
          <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 1000))} rows={4} placeholder={accept ? "จะเปิดคลิปแบบไหน ถ่ายได้ช่วงไหน" : ""} className={areaClass} />
        </Field>
        {accept && <p className="text-sm text-ink-2">ยังไม่ใช่การเริ่มงาน แบรนด์ตกลงจ้างและเงินเข้า Safe Pay แล้วงานจะขึ้นใน “งานที่กำลังทำ”</p>}
        <Problem>{answer.error}</Problem>
      </div>
    </Modal>
  );
}

/* ---------------- orders ---------------- */

/** what the creator does next; `mine` = the order is waiting for them */
function creatorNext(o: Order): { mine?: boolean; text: string } {
  if (isStuck(o)) return { text: stuckText(o) };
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
      <Link href={`/orders/${o.id}`} className={cn(listRow, "flex items-start gap-3.5 py-4")}>
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", next.mine ? "bg-sky-tint" : "bg-n-100")}>
          <Mark kind={next.mine ? "now" : st.mark === "now" ? "wait" : st.mark} className={cn(st.mark === "tick" && !next.mine && "text-good")} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-medium">{o.title}</span>
          <Facts as="span" className="mt-0.5 text-sm text-ink-2">
            {o.buyerName}
            {st.label}
          </Facts>
          <span className={cn("mt-1 block text-sm", next.mine ? "font-medium text-ink" : "text-ink-2")}>{next.text}</span>
        </span>
        <span className="shrink-0 text-right text-sm text-ink-2">
          <span className="tnum block text-lg font-semibold text-ink">{baht(net)}</span>
          คุณได้รับ
        </span>
      </Link>
    </li>
  );
}

/* ---------------- deal links ---------------- */

function DealRow({ d, onChange }: { d: DealInvite; onChange: (d: DealInvite) => void }) {
  const [now] = useState(() => Date.now());
  const [asking, setAsking] = useState(false);
  const { busy, error: err, run } = useSubmit();
  const expired = d.status === "cancelled" && Date.parse(d.expiresAt) < now;
  const state: { kind: MarkKind; text: string } =
    d.status === "accepted"
      ? { kind: "tick", text: "ลูกค้ากดรับแล้ว" }
      : d.status === "open"
        ? { kind: "wait", text: `รอลูกค้ากดรับ ลิงก์ใช้ได้ถึง ${thDate(d.expiresAt)}` }
        : { kind: "strike", text: expired ? "ลิงก์หมดอายุแล้ว" : "ยกเลิกแล้ว" };
  const cancel = async () => {
    await run(async () => {
      const r = await api<{ deal: DealInvite }>(`/v1/market/deals/${d.id}/cancel`, { method: "POST" });
      setAsking(false);
      onChange(r.deal);
    });
  };
  return (
    <li className="py-4 last:pb-0">
      <div>
        <div className="flex items-start justify-between gap-3">
          <p className={cn("min-w-0 break-words text-base font-medium", d.status === "cancelled" && "text-ink-2")}>{d.title}</p>
          {d.status === "open" && (
            <Button variant="quiet" size="sm" className="-my-2 -mr-3 shrink-0 !px-3" onClick={() => setAsking(true)}>
              ยกเลิก
            </Button>
          )}
        </div>
        <Facts className="tnum mt-0.5 text-sm text-ink-2">
          {d.clientName || null}
          {baht(d.price)}
        </Facts>
        <p className="mt-1 flex items-center gap-2 text-sm">
          <Mark kind={state.kind} className={cn("size-4", state.kind === "tick" && "text-good", state.kind === "strike" && "text-n-500")} />
          {state.text}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
        {d.status === "open" && (
          <>
            <CopyButton text={dealUrl(d.token)} label="คัดลอกลิงก์" />
            <CopyButton text={dealMessage(d)} label="พร้อมข้อความ" />
          </>
        )}
        {d.status === "accepted" && d.orderId && (
          <ButtonLink href={`/orders/${d.orderId}`} variant="line" size="sm">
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

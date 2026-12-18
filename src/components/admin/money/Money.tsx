"use client";

/**
 * /admin/money: everything about money a person has to decide. Edity moves no money itself:
 * transfers are made in the bank app and written down here.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useApi } from "@/lib/api/hooks";
import { useRest } from "@/lib/api/pages";
import type { AdminDispute, AdminMoney, AdminPayment, AdminPayout, PaymentMode } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { LoadMore } from "@/components/ui/LoadMore";
import { Mark } from "@/components/ui/Marks";
import { AdminPage } from "../AdminShell";
import { ago, baht, dateTime, ErrorLine, Nothing, Panel, Stat, Stats } from "../ui";
import { ConfirmPayment, PayPayout, RefundPayment, RejectPayment, SettleDispute, VoidPayout } from "./dialogs";
import { OrderLook } from "./OrderLook";
import { Royalties } from "./Royalties";
import { Skeleton } from "@/components/ui/Skeleton";

const MODE: Record<PaymentMode, string> = {
  auto: "สลิปตรวจกับธนาคารอัตโนมัติ ที่ขึ้นตรงนี้คือสลิปที่ระบบตัดสินเองไม่ได้",
  manual: "ผู้ดูแลตรวจสลิปเองทุกใบ",
  test: "โหมดทดสอบ ไม่มีเงินจริง",
  closed: "ยังไม่เปิดรับเงิน ตั้งค่าบัญชีรับเงินก่อน",
};
const PAY_STATUS: Record<AdminPayment["status"], string> = { pending: "รอชำระ", review: "รอตรวจ", paid: "รับเงินแล้ว", rejected: "ไม่รับสลิป", expired: "หมดเวลา", cancelled: "ยกเลิก" };
const SOURCE: Record<AdminPayout["source"], string> = { order: "ค่าจ้างงาน", style_pack: "ขาย Style Pack", royalty: "ส่วนแบ่งเทมเพลต" };

type Open =
  | { kind: "confirm" | "reject" | "refund"; p: AdminPayment }
  | { kind: "pay" | "void"; y: AdminPayout }
  | { kind: "look" | "settle"; d: AdminMoney["disputes"][number] }
  | null;

export function Money() {
  const { data, error, reload } = useApi<AdminMoney>("/v1/admin/money");
  const [open, setOpen] = useState<Open>(null);
  const [done, setDone] = useState<string | null>(null);
  const finish = (text: string) => {
    setOpen(null);
    setDone(text);
    reload();
  };
  const close = () => setOpen(null);

  return (
    <AdminPage title="เงินเข้าและออก" sub="ตรวจสลิป โอนให้ครีเอเตอร์ คืนเงิน และตัดสินงานที่มีปัญหา ทุกการกดเก็บไว้ในบันทึกการแก้ไข">
      {error && <ErrorLine error={error} onRetry={reload} />}
      {done && (
        <p role="status" className="flex items-center gap-2.5 rounded-2xl bg-good-tint px-4 py-3 text-sm font-medium text-good">
          <Mark kind="tick" />
          {done}
        </p>
      )}
      {!data ? !error && <Skeleton className="h-[560px]" /> : <Body m={data} onOpen={setOpen} onShared={finish} />}

      {open?.kind === "confirm" && <ConfirmPayment p={open.p} onDone={finish} onClose={close} />}
      {open?.kind === "reject" && <RejectPayment p={open.p} onDone={finish} onClose={close} />}
      {open?.kind === "refund" && <RefundPayment p={open.p} onDone={finish} onClose={close} />}
      {open?.kind === "pay" && <PayPayout p={open.y} onDone={finish} onClose={close} />}
      {open?.kind === "void" && <VoidPayout p={open.y} onDone={finish} onClose={close} />}
      {open?.kind === "look" && <OrderLook id={open.d.id} onSettle={() => setOpen({ kind: "settle", d: open.d })} onClose={close} />}
      {open?.kind === "settle" && <SettleDispute d={open.d} onDone={finish} onClose={close} />}
    </AdminPage>
  );
}

function Body({ m, onOpen, onShared }: { m: AdminMoney; onOpen: (o: Open) => void; onShared: (text: string) => void }) {
  const review = useRest<AdminPayment>("/v1/admin/money/list/review", { items: m.review, page: m.pages.review });
  const recent = useRest<AdminPayment>("/v1/admin/money/list/recent", { items: m.recent, page: m.pages.recent });
  const unpaid = useRest<AdminPayment>("/v1/admin/money/list/unpaid", { items: m.unpaid, page: m.pages.unpaid });
  const payouts = useRest<AdminPayout>("/v1/admin/money/list/payouts", { items: m.payouts, page: m.pages.payouts });
  const disputes = useRest<AdminDispute>("/v1/admin/money/list/disputes", { items: m.disputes, page: m.pages.disputes });
  // one list feeds two panels each time: what still has to be paid comes first in it
  const due = recent.items.filter((p) => p.refundThb > p.refundedThb);
  const past = recent.items.filter((p) => p.refundThb <= p.refundedThb);
  const owed = payouts.items.filter((p) => p.status === "pending");
  const settled = payouts.items.filter((p) => p.status !== "pending");
  const refundThb = due.reduce((s, p) => s + p.refundThb - p.refundedThb, 0);
  /** nothing settled in sight yet: there may be more to pay on the next page */
  const orMore = (open: unknown[], closed: unknown[], left: boolean) => `${open.length} รายการ${left && !closed.length ? "ขึ้นไป" : ""}`;

  // a queue with something in it takes the full width; the empty ones stand two by two
  const empty = [review.items, disputes.items, owed, due].map((q) => q.length === 0);
  const lone = empty.filter(Boolean).length % 2 ? empty.lastIndexOf(true) : -1;
  const span = (i: number) => (!empty[i] || i === lone ? "@4xl:col-span-2" : undefined);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Stats>
        <Stat label="สลิปรอตรวจ" value={baht(m.totals.reviewThb)} sub={`${review.more.total} รายการ`} />
        <Stat label="รอโอนให้ผู้รับ" value={baht(m.totals.payoutsThb)} sub={orMore(owed, settled, payouts.more.left)} />
        <Stat label="รอโอนคืน" value={baht(refundThb)} sub={orMore(due, past, recent.more.left)} />
        <Stat label="พักไว้ใน Safe Pay" value={baht(m.totals.heldThb)} sub="เงินของผู้จ้าง งานยังไม่จบ ไม่ใช่รายได้" />
      </Stats>

      <div className="grid grid-flow-row-dense grid-cols-[minmax(0,1fr)] gap-4 @4xl:grid-cols-2">
        <Panel title="สลิปรอตรวจ" sub={MODE[m.mode]} className={span(0)}>
          <Rows empty="ไม่มีสลิปรอตรวจ">
            {review.items.map((p) => (
              <Row key={p.id} who={<Person u={p.user} />} what={p.label} meta={p.slipAt ? `ส่งสลิป ${ago(p.slipAt)}` : `เปิดรายการ ${ago(p.createdAt)}`} amount={p.amountThb}>
                <Button variant="line" size="sm" onClick={() => onOpen({ kind: "confirm", p })}>
                  ดูสลิปและยืนยัน
                </Button>
                <Button variant="quiet" size="sm" onClick={() => onOpen({ kind: "reject", p })}>
                  ไม่รับ
                </Button>
              </Row>
            ))}
          </Rows>
          <LoadMore more={review.more} small />
        </Panel>

        <Panel title="งานที่มีปัญหา รอตัดสิน" sub="สอบถามทั้งสองฝั่งก่อนตัดสิน เงินยังพักอยู่จนกว่าจะตัดสิน" className={span(1)}>
          <Rows empty="ไม่มีงานที่รอตัดสิน">
            {disputes.items.map((d) => (
              <Row
                key={d.id}
                who={
                  <span className="font-medium">
                    {d.buyerName} จ้าง {d.creatorName}
                  </span>
                }
                what={d.title}
                meta={`แจ้ง ${ago(d.at)}, ออเดอร์ ${d.id}${d.note ? `, ${d.note}` : ""}`}
                amount={d.amountThb}
              >
                <Button variant="line" size="sm" onClick={() => onOpen({ kind: "look", d })}>
                  ดูงานและตัดสิน
                </Button>
              </Row>
            ))}
          </Rows>
          <LoadMore more={disputes.more} small />
        </Panel>

        <Panel title="ต้องโอนให้ผู้รับ" sub="โอนในแอปธนาคารก่อน แล้วกลับมาบันทึกเลขอ้างอิง" className={span(2)}>
          <Rows empty="ไม่มียอดค้างโอน">
            {owed.map((y) => (
              <Row
                key={y.id}
                who={<Person u={y.user} />}
                what={`${SOURCE[y.source]}: ${y.label}`}
                meta={
                  y.account && (y.account.promptPayId || y.account.bankAccount)
                    ? `${y.account.fullName}, ${y.account.promptPayId ? `พร้อมเพย์ ${y.account.promptPayId}` : `${y.account.bankName} ${y.account.bankAccount}`}, ค้างมา ${ago(y.createdAt)}`
                    : "ผู้รับยังไม่ได้กรอกบัญชีรับเงิน ติดต่อทางอีเมลก่อน"
                }
                amount={y.netThb}
                sub={y.feeThb > 0 ? `จาก ${baht(y.grossThb)} หักค่าบริการ ${baht(y.feeThb)}` : undefined}
              >
                <Button variant="line" size="sm" onClick={() => onOpen({ kind: "pay", y })}>
                  บันทึกว่าโอนแล้ว
                </Button>
                <Button variant="quiet" size="sm" onClick={() => onOpen({ kind: "void", y })}>
                  ยกเลิกยอด
                </Button>
              </Row>
            ))}
          </Rows>
          {!settled.length && <LoadMore more={payouts.more} small />}
        </Panel>

        <Panel title="ต้องโอนคืนผู้ซื้อ" sub="งานที่ยกเลิกหรือแพ้ข้อพิพาท และเงินที่เข้ามาแล้วส่งของให้ไม่ได้" className={span(3)}>
          <Rows empty="ไม่มียอดที่ต้องคืน">
            {due.map((p) => (
              <Row key={p.id} who={<Person u={p.user} />} what={p.label} meta={p.note || `จ่ายเข้ามา ${baht(p.amountThb)}`} amount={p.refundThb - p.refundedThb}>
                <Button variant="line" size="sm" onClick={() => onOpen({ kind: "refund", p })}>
                  บันทึกว่าคืนแล้ว
                </Button>
              </Row>
            ))}
          </Rows>
          {!past.length && <LoadMore more={recent.more} small />}
        </Panel>

      </div>

      <Royalties onShared={onShared} />

      {unpaid.items.length > 0 && (
        <Panel title="เปิดรายการไว้แต่ยังไม่ส่งสลิป" sub="14 วันล่าสุด ถ้ามีเงินเข้าตรงกับรายการไหน ยืนยันด้วยเลขอ้างอิงจากธนาคารได้">
          <Rows empty="">
            {unpaid.items.map((p) => (
              <Row key={p.id} who={<Person u={p.user} />} what={p.label} meta={`${PAY_STATUS[p.status]}, เปิดรายการ ${ago(p.createdAt)}`} amount={p.amountThb}>
                <Button variant="line" size="sm" onClick={() => onOpen({ kind: "confirm", p })}>
                  เงินเข้าแล้ว ยืนยัน
                </Button>
              </Row>
            ))}
          </Rows>
          <LoadMore more={unpaid.more} small />
        </Panel>
      )}

      <Panel title="รายการรับเงินล่าสุด">
        <Rows empty="ยังไม่มีรายการ">
          {past.map((p) => (
            <Row
              key={p.id}
              who={<Person u={p.user} />}
              what={p.label}
              meta={[PAY_STATUS[p.status], p.provider === "simulated" && "โหมดทดสอบ ไม่มีเงินจริง", dateTime(p.paidAt ?? p.createdAt), p.refundedThb > 0 && `คืนไปแล้ว ${baht(p.refundedThb)}`, p.status === "rejected" && p.note].filter(Boolean).join(", ")}
              amount={p.amountThb}
              slot={past.some((x) => x.status === "rejected")}
            >
              {p.status === "rejected" && (
                <Button variant="line" size="sm" onClick={() => onOpen({ kind: "confirm", p })}>
                  เงินเข้าจริง ยืนยัน
                </Button>
              )}
            </Row>
          ))}
        </Rows>
        {past.length > 0 && <LoadMore more={recent.more} small />}
      </Panel>

      {settled.length > 0 && (
        <Panel title="โอนและยกเลิกไปแล้ว">
          <Rows empty="">
            {settled.map((y) => (
              <Row
                key={y.id}
                who={<Person u={y.user} />}
                what={`${SOURCE[y.source]}: ${y.label}`}
                meta={y.status === "void" ? "ยกเลิกยอด" : [`โอนเมื่อ ${y.paidAt ? dateTime(y.paidAt) : "-"}`, y.transferRef && `อ้างอิง ${y.transferRef}`, y.whtThb > 0 && `หักภาษี ${baht(y.whtThb)}`].filter(Boolean).join(", ")}
                amount={y.status === "void" ? y.netThb : y.netThb - y.whtThb}
              />
            ))}
          </Rows>
          <LoadMore more={payouts.more} small />
        </Panel>
      )}
    </div>
  );
}

function Person({ u }: { u: AdminPayment["user"] }) {
  if (!u) return <span className="text-ink-2">บัญชีที่ถูกลบ</span>;
  return (
    <>
      <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
        {u.name}
      </Link>
      <span className="block break-all text-sm text-ink-2">{u.email}</span>
    </>
  );
}

function Rows({ empty, children }: { empty: string; children: ReactNode[] }) {
  if (!children.length) return <Nothing>{empty}</Nothing>;
  return <ul className="-mb-2 -mt-2 divide-y divide-line-2">{children}</ul>;
}

/** `slot` keeps the place of the buttons on a row that has none, so the amounts stay in one line */
function Row({ who, what, meta, amount, sub, slot, children }: { who: ReactNode; what: string; meta: string; amount: number; sub?: string; slot?: boolean; children?: ReactNode }) {
  const acts = !!children || slot;
  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-1.5 py-3 text-sm @3xl:items-center",
        acts ? "@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_9.5rem_15.5rem]" : "@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_9.5rem]",
      )}
    >
      <div className="min-w-0">{who}</div>
      <div className="min-w-0 @max-3xl:col-span-2">
        <p className="break-words">{what}</p>
        <p className="break-words text-sm text-ink-2">{meta}</p>
      </div>
      <div className="text-right @max-3xl:col-start-2 @max-3xl:row-start-1">
        <p className="tnum whitespace-nowrap text-base font-semibold">{baht(amount)}</p>
        {sub && <p className="tnum text-xs text-ink-2">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-1.5 @max-3xl:col-span-2 @max-3xl:pt-1 @3xl:justify-end">{children}</div>}
    </li>
  );
}

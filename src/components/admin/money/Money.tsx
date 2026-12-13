"use client";

/**
 * /admin/money: everything about money a person has to decide. Edity moves no money itself:
 * transfers are made in the bank app and written down here.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useApi } from "@/lib/api/hooks";
import type { AdminMoney, AdminPayment, AdminPayout, PaymentMode } from "@/lib/api/types";
import { Button } from "@/components/ui/Button";
import { AdminPage } from "../AdminShell";
import { ago, baht, dateTime, ErrorLine, Panel, Skeleton, Stat } from "../ui";
import { ConfirmPayment, PayPayout, RefundPayment, RejectPayment, SettleDispute, VoidPayout } from "./dialogs";
import { OrderLook } from "./OrderLook";
import { Royalties } from "./Royalties";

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
        <p role="status" className="mb-4 rounded-[12px] border border-line-2 bg-white px-4 py-3 text-[14.5px] font-medium">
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
  const due = m.recent.filter((p) => p.refundThb > p.refundedThb);
  const past = m.recent.filter((p) => p.refundThb <= p.refundedThb);
  const owed = m.payouts.filter((p) => p.status === "pending");
  const settled = m.payouts.filter((p) => p.status !== "pending");
  const refundThb = due.reduce((s, p) => s + p.refundThb - p.refundedThb, 0);

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="สลิปรอตรวจ" value={baht(m.totals.reviewThb)} sub={`${m.review.length} รายการ`} />
        <Stat label="รอโอนให้ผู้รับ" value={baht(m.totals.payoutsThb)} sub={`${owed.length} รายการ`} />
        <Stat label="รอโอนคืน" value={baht(refundThb)} sub={`${due.length} รายการ`} />
        <Stat label="พักไว้ใน Safe Pay" value={baht(m.totals.heldThb)} sub="เงินของผู้จ้าง งานยังไม่จบ ไม่ใช่รายได้" />
      </div>

      <Panel title="สลิปรอตรวจ" sub={MODE[m.mode]}>
        <Rows empty="ไม่มีสลิปรอตรวจ">
          {m.review.map((p) => (
            <Row key={p.id} who={<Person u={p.user} />} what={p.label} meta={p.slipAt ? `ส่งสลิป ${ago(p.slipAt)}` : `เปิดรายการ ${ago(p.createdAt)}`} amount={p.amountThb}>
              <Button size="sm" className="h-10" onClick={() => onOpen({ kind: "confirm", p })}>
                ดูสลิปและยืนยัน
              </Button>
              <Button variant="quiet" size="sm" className="h-10" onClick={() => onOpen({ kind: "reject", p })}>
                ไม่รับ
              </Button>
            </Row>
          ))}
        </Rows>
      </Panel>

      <Panel title="งานที่มีปัญหา รอตัดสิน" sub="สอบถามทั้งสองฝั่งก่อนตัดสิน เงินยังพักอยู่จนกว่าจะตัดสิน">
        <Rows empty="ไม่มีงานที่รอตัดสิน">
          {m.disputes.map((d) => (
            <Row
              key={d.id}
              who={
                <span className="font-medium">
                  {d.buyerName} จ้าง {d.creatorName}
                </span>
              }
              what={d.title}
              meta={`แจ้ง ${ago(d.at)} · ออเดอร์ ${d.id}${d.note ? ` · ${d.note}` : ""}`}
              amount={d.amountThb}
            >
              <Button size="sm" className="h-10" onClick={() => onOpen({ kind: "look", d })}>
                ดูงานและตัดสิน
              </Button>
            </Row>
          ))}
        </Rows>
      </Panel>

      <Panel title="ต้องโอนให้ผู้รับ" sub="โอนในแอปธนาคารก่อน แล้วกลับมาบันทึกเลขอ้างอิง">
        <Rows empty="ไม่มียอดค้างโอน">
          {owed.map((y) => (
            <Row
              key={y.id}
              who={<Person u={y.user} />}
              what={`${SOURCE[y.source]} · ${y.label}`}
              meta={
                y.account && (y.account.promptPayId || y.account.bankAccount)
                  ? `${y.account.fullName} · ${y.account.promptPayId ? `พร้อมเพย์ ${y.account.promptPayId}` : `${y.account.bankName} ${y.account.bankAccount}`} · ค้างมา ${ago(y.createdAt)}`
                  : "ผู้รับยังไม่ได้กรอกบัญชีรับเงิน ติดต่อทางอีเมลก่อน"
              }
              amount={y.netThb}
              sub={y.feeThb > 0 ? `จาก ${baht(y.grossThb)} หักค่าบริการ ${baht(y.feeThb)}` : undefined}
            >
              <Button size="sm" className="h-10" onClick={() => onOpen({ kind: "pay", y })}>
                บันทึกว่าโอนแล้ว
              </Button>
              <Button variant="quiet" size="sm" className="h-10" onClick={() => onOpen({ kind: "void", y })}>
                ยกเลิกยอด
              </Button>
            </Row>
          ))}
        </Rows>
      </Panel>

      <Panel title="ต้องโอนคืนผู้ซื้อ" sub="งานที่ยกเลิกหรือแพ้ข้อพิพาท และเงินที่เข้ามาแล้วส่งของให้ไม่ได้">
        <Rows empty="ไม่มียอดที่ต้องคืน">
          {due.map((p) => (
            <Row key={p.id} who={<Person u={p.user} />} what={p.label} meta={p.note || `จ่ายเข้ามา ${baht(p.amountThb)}`} amount={p.refundThb - p.refundedThb}>
              <Button size="sm" className="h-10" onClick={() => onOpen({ kind: "refund", p })}>
                บันทึกว่าคืนแล้ว
              </Button>
            </Row>
          ))}
        </Rows>
      </Panel>

      <Royalties onShared={onShared} />

      {m.unpaid.length > 0 && (
        <Panel title="เปิดรายการไว้แต่ยังไม่ส่งสลิป" sub="14 วันล่าสุด ถ้ามีเงินเข้าตรงกับรายการไหน ยืนยันด้วยเลขอ้างอิงจากธนาคารได้">
          <Rows empty="">
            {m.unpaid.map((p) => (
              <Row key={p.id} who={<Person u={p.user} />} what={p.label} meta={`${PAY_STATUS[p.status]} · เปิดรายการ ${ago(p.createdAt)}`} amount={p.amountThb}>
                <Button variant="quiet" size="sm" className="h-10" onClick={() => onOpen({ kind: "confirm", p })}>
                  เงินเข้าแล้ว ยืนยัน
                </Button>
              </Row>
            ))}
          </Rows>
        </Panel>
      )}

      <Panel title="รายการรับเงินล่าสุด">
        <Rows empty="ยังไม่มีรายการ">
          {past.map((p) => (
            <Row
              key={p.id}
              who={<Person u={p.user} />}
              what={p.label}
              meta={[PAY_STATUS[p.status], p.provider === "simulated" && "โหมดทดสอบ ไม่มีเงินจริง", dateTime(p.paidAt ?? p.createdAt), p.refundedThb > 0 && `คืนไปแล้ว ${baht(p.refundedThb)}`, p.status === "rejected" && p.note].filter(Boolean).join(" · ")}
              amount={p.amountThb}
            >
              {p.status === "rejected" && (
                <Button variant="quiet" size="sm" className="h-10" onClick={() => onOpen({ kind: "confirm", p })}>
                  เงินเข้าจริง ยืนยัน
                </Button>
              )}
            </Row>
          ))}
        </Rows>
      </Panel>

      {settled.length > 0 && (
        <Panel title="โอนและยกเลิกไปแล้ว">
          <Rows empty="">
            {settled.map((y) => (
              <Row
                key={y.id}
                who={<Person u={y.user} />}
                what={`${SOURCE[y.source]} · ${y.label}`}
                meta={y.status === "void" ? "ยกเลิกยอด" : [`โอนเมื่อ ${y.paidAt ? dateTime(y.paidAt) : "-"}`, y.transferRef && `อ้างอิง ${y.transferRef}`, y.whtThb > 0 && `หักภาษี ${baht(y.whtThb)}`].filter(Boolean).join(" · ")}
                amount={y.status === "void" ? y.netThb : y.netThb - y.whtThb}
              />
            ))}
          </Rows>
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
      <span className="block break-all text-[13px] text-ink-2">{u.email}</span>
    </>
  );
}

function Rows({ empty, children }: { empty: string; children: ReactNode[] }) {
  if (!children.length) return <p className="text-[14.5px] text-ink-2">{empty}</p>;
  return <ul className="divide-y divide-line-2 border-t border-line-2">{children}</ul>;
}

function Row({ who, what, meta, amount, sub, children }: { who: ReactNode; what: string; meta: string; amount: number; sub?: string; children?: ReactNode }) {
  return (
    <li className="grid gap-x-5 gap-y-2 py-3 text-[14.5px] md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto_auto] md:items-center">
      <div className="min-w-0">{who}</div>
      <div className="min-w-0">
        <p className="break-words">{what}</p>
        <p className="break-words text-[13px] text-ink-2">{meta}</p>
      </div>
      <div className="md:text-right">
        <p className="tnum whitespace-nowrap text-[15.5px] font-semibold">{baht(amount)}</p>
        {sub && <p className="tnum text-[12.5px] text-ink-2">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-1.5 md:justify-end">{children}</div>}
    </li>
  );
}

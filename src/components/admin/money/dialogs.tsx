"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import type { AdminMoney, AdminPayment, AdminPayout } from "@/lib/api/types";
import { areaClass, Chips, Field, inputClass, NumberInput } from "@/components/workspace/form";
import { baht, dateTime } from "../ui";
import { ConfirmMoney } from "./ConfirmMoney";

type Done = { onDone: (text: string) => void; onClose: () => void };
type Person = { name: string; email: string } | null;
export const whoOf = (u: Person) => (u ? `${u.name} (${u.email})` : "บัญชีที่ถูกลบ");

/** the buyer's slip, opened through its signed link */
function Slip({ p }: { p: AdminPayment }) {
  if (!p.slipUrl) return <p className="text-[14.5px] text-ink-2">รายการนี้ไม่มีสลิปแนบ เช็กรายการเงินเข้าในแอปธนาคารแล้วใส่เลขอ้างอิง</p>;
  return (
    <a href={p.slipUrl} target="_blank" rel="noreferrer" className="block w-fit text-[14px] font-medium underline underline-offset-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a signed link */}
      <img src={p.slipUrl} alt="สลิปที่ผู้ซื้อส่งมา" className="mb-1.5 max-h-[340px] rounded-[12px] border border-line" />
      เปิดสลิปเต็มขนาด
    </a>
  );
}

const about = (p: AdminPayment): [string, string][] => [
  ["รายการ", p.label],
  ...(p.slipRef ? ([["เลขอ้างอิงบนสลิป", p.slipRef]] as [string, string][]) : []),
  ...(p.slipAt ? ([["ส่งสลิปเมื่อ", dateTime(p.slipAt)]] as [string, string][]) : []),
];

export function ConfirmPayment({ p, onDone, onClose }: { p: AdminPayment } & Done) {
  const [ref, setRef] = useState("");
  // the slip service already read the number; otherwise it is typed from the slip, so that one transfer cannot pay twice
  const needsRef = p.status !== "review" || !p.slipRef;
  return (
    <ConfirmMoney
      title="ยืนยันว่าเงินเข้าแล้ว"
      sub="เช็กยอดและชื่อผู้โอนในแอปธนาคารก่อน ยืนยันแล้วระบบส่งของที่ซื้อให้ทันที และย้อนกลับในหน้านี้ไม่ได้"
      amountLabel="ยอดที่ต้องเข้า"
      amount={baht(p.amountThb, true)}
      who={whoOf(p.user)}
      rows={about(p)}
      check={() => (needsRef && ref.replace(/[^0-9a-z]/gi, "").length < 6 ? "ใส่เลขอ้างอิงของรายการโอน อย่างน้อย 6 ตัว" : null)}
      send={() => api(`/v1/admin/money/payments/${p.id}/confirm`, { body: ref.trim() ? { bankRef: ref.trim() } : {} })}
      action={`ยืนยันรับ ${baht(p.amountThb, true)}`}
      onDone={() => onDone(`ยืนยันรับ ${baht(p.amountThb, true)} จาก ${p.user?.name ?? "ผู้ซื้อ"} แล้ว`)}
      onClose={onClose}
    >
      <Slip p={p} />
      <Field label="เลขอ้างอิงของรายการโอน" hint={needsRef ? "พิมพ์ตามที่เห็นบนสลิป เลขเดียวกันใช้ยืนยันได้ครั้งเดียว สลิปเก่าจึงใช้ซ้ำไม่ได้" : undefined} optional={!needsRef}>
        <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} autoComplete="off" className={inputClass} />
      </Field>
    </ConfirmMoney>
  );
}

export function RejectPayment({ p, onDone, onClose }: { p: AdminPayment } & Done) {
  const [note, setNote] = useState("");
  return (
    <ConfirmMoney
      title="ไม่รับสลิปนี้"
      sub="ผู้ซื้อเห็นเหตุผลนี้ และส่งสลิปใหม่ได้"
      amountLabel="ยอดของรายการ"
      amount={baht(p.amountThb, true)}
      who={whoOf(p.user)}
      rows={about(p)}
      check={() => (note.trim().length < 4 ? "บอกเหตุผลสั้น ๆ ให้ผู้ซื้อรู้ว่าต้องแก้อะไร" : null)}
      send={() => api(`/v1/admin/money/payments/${p.id}/reject`, { body: { note: note.trim() } })}
      action="ไม่รับสลิป"
      danger
      onDone={() => onDone(`ไม่รับสลิปของ ${p.user?.name ?? "ผู้ซื้อ"} แล้ว`)}
      onClose={onClose}
    >
      <Slip p={p} />
      <Field label="เหตุผลที่บอกผู้ซื้อ">
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="เช่น ยอดในสลิปไม่ตรงกับรายการ" className={inputClass} />
      </Field>
    </ConfirmMoney>
  );
}

export function RefundPayment({ p, onDone, onClose }: { p: AdminPayment } & Done) {
  const [ref, setRef] = useState("");
  const due = p.refundThb - p.refundedThb;
  return (
    <ConfirmMoney
      title="บันทึกว่าโอนคืนแล้ว"
      sub="โอนคืนในแอปธนาคารก่อน หน้านี้แค่บันทึก ไม่ได้โอนเงินให้"
      amountLabel="ยอดที่ต้องคืน"
      amount={baht(due, true)}
      who={whoOf(p.user)}
      rows={[["รายการ", p.label], ["จ่ายเข้ามา", baht(p.amountThb, true)], ...(p.note ? ([["เหตุผล", p.note]] as [string, string][]) : [])]}
      check={() => (ref.trim().length < 4 ? "ใส่เลขอ้างอิงการโอนคืน" : null)}
      send={() => api(`/v1/admin/money/payments/${p.id}/refunded`, { body: { ref: ref.trim() } })}
      action={`บันทึกว่าคืน ${baht(due, true)}`}
      onDone={() => onDone(`บันทึกการคืนเงิน ${baht(due, true)} ให้ ${p.user?.name ?? "ผู้ซื้อ"} แล้ว`)}
      onClose={onClose}
    >
      <Field label="เลขอ้างอิงการโอนคืน">
        <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} autoComplete="off" className={inputClass} />
      </Field>
    </ConfirmMoney>
  );
}

export function PayPayout({ p, onDone, onClose }: { p: AdminPayout } & Done) {
  const [ref, setRef] = useState("");
  const [wht, setWht] = useState("");
  const tax = Number(wht) || 0;
  const a = p.account;
  const max = Math.floor(p.netThb * 0.15);
  return (
    <ConfirmMoney
      title="บันทึกว่าโอนให้แล้ว"
      sub="โอนในแอปธนาคารก่อน หน้านี้แค่บันทึก ไม่ได้โอนเงินให้"
      amountLabel="ยอดที่ต้องโอน"
      amount={baht(p.netThb - tax, true)}
      who={whoOf(p.user)}
      rows={[
        ["รายการ", p.label],
        ["ชื่อบัญชี", a?.fullName || "ยังไม่ได้กรอก"],
        ["พร้อมเพย์", a?.promptPayId || "ยังไม่ได้กรอก"],
        ["บัญชีธนาคาร", a?.bankAccount ? `${a.bankName} ${a.bankAccount}` : "ยังไม่ได้กรอก"],
        ...(tax > 0 ? ([["ก่อนหักภาษี", baht(p.netThb, true)]] as [string, string][]) : []),
      ]}
      check={() => (ref.trim().length < 4 ? "ใส่เลขอ้างอิงการโอน" : tax > max ? `ภาษีหัก ณ ที่จ่ายใส่ได้ไม่เกิน ${baht(max)} (15% ของยอด)` : null)}
      send={() => api(`/v1/admin/money/payouts/${p.id}/paid`, { body: { transferRef: ref.trim(), whtThb: tax } })}
      action={`บันทึกว่าโอน ${baht(p.netThb - tax, true)}`}
      onDone={() => onDone(`บันทึกการโอน ${baht(p.netThb - tax, true)} ให้ ${p.user?.name ?? "ผู้รับ"} แล้ว`)}
      onClose={onClose}
    >
      <Field label="ภาษีหัก ณ ที่จ่าย" hint="ใส่เฉพาะเมื่อหักไว้จริง ผู้รับจะเห็นยอดนี้ในหน้าการเงิน" optional>
        <NumberInput value={wht} onChange={setWht} suffix="บาท" />
      </Field>
      <Field label="เลขอ้างอิงการโอน">
        <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} autoComplete="off" className={inputClass} />
      </Field>
    </ConfirmMoney>
  );
}

export function VoidPayout({ p, onDone, onClose }: { p: AdminPayout } & Done) {
  const [note, setNote] = useState("");
  return (
    <ConfirmMoney
      title="ยกเลิกยอดนี้"
      sub="ใช้เมื่อไม่ต้องโอนแล้วจริง ๆ ผู้รับจะไม่ได้เงินก้อนนี้ และย้อนกลับในหน้านี้ไม่ได้"
      amountLabel="ยอดที่จะไม่โอน"
      amount={baht(p.netThb, true)}
      who={whoOf(p.user)}
      rows={[["รายการ", p.label]]}
      check={() => (note.trim().length < 4 ? "บอกเหตุผลสั้น ๆ เก็บไว้ในบันทึก" : null)}
      send={() => api(`/v1/admin/money/payouts/${p.id}/void`, { body: { note: note.trim() } })}
      action={`ยกเลิกยอด ${baht(p.netThb, true)}`}
      danger
      onDone={() => onDone(`ยกเลิกยอด ${baht(p.netThb, true)} ของ ${p.user?.name ?? "ผู้รับ"} แล้ว`)}
      onClose={onClose}
    >
      <Field label="เหตุผล">
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={inputClass} />
      </Field>
    </ConfirmMoney>
  );
}

const OUTCOMES = [
  ["release", "ปล่อยเงินให้ครีเอเตอร์"],
  ["refund", "คืนเงินให้ผู้จ้าง"],
] as const;

export function SettleDispute({ d, onDone, onClose }: { d: AdminMoney["disputes"][number] } & Done) {
  const [outcome, setOutcome] = useState<"release" | "refund" | "">("");
  const [note, setNote] = useState("");
  const to = outcome === "release" ? d.creatorName : outcome === "refund" ? d.buyerName : "";
  return (
    <ConfirmMoney
      title="ตัดสินงานที่มีปัญหา"
      sub="ทั้งสองฝั่งเห็นผลและเหตุผลทันที เปลี่ยนคำตัดสินในหน้านี้ไม่ได้"
      amountLabel="เงินที่พักไว้"
      amount={baht(d.amountThb, true)}
      who={`ผู้จ้าง ${d.buyerName} และครีเอเตอร์ ${d.creatorName}`}
      rows={[["งาน", d.title], ["ปัญหาที่แจ้ง", d.note || "ไม่ได้บอกเหตุผล"], ...(to ? ([["เงินไปที่", to]] as [string, string][]) : [])]}
      check={() => (!outcome ? "เลือกว่าจะปล่อยเงินหรือคืนเงิน" : note.trim().length < 10 ? "เขียนเหตุผลอย่างน้อย 10 ตัวอักษร ทั้งสองฝั่งจะเห็นข้อความนี้" : null)}
      send={() => api(`/v1/admin/money/orders/${d.id}/settle`, { body: { outcome, note: note.trim() } })}
      action={outcome === "refund" ? `คืนเงินให้ ${d.buyerName}` : outcome === "release" ? `ปล่อยเงินให้ ${d.creatorName}` : "บันทึกคำตัดสิน"}
      danger={outcome === "refund"}
      onDone={() => onDone(outcome === "refund" ? `ตัดสินให้คืนเงิน ${d.buyerName} แล้ว ยอดคืนขึ้นในรายการคืนเงิน` : `ตัดสินให้ปล่อยเงิน ${d.creatorName} แล้ว ยอดขึ้นในรายการรอโอน`)}
      onClose={onClose}
    >
      <div>
        <p className="mb-1.5 text-[14px] font-semibold">คำตัดสิน</p>
        <Chips<"release" | "refund"> options={OUTCOMES} value={outcome ? [outcome] : []} onChange={(v) => setOutcome(v[0] ?? "")} single label="คำตัดสิน" />
      </div>
      <Field label="เหตุผลที่บอกทั้งสองฝั่ง">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={1000} className={areaClass} />
      </Field>
    </ConfirmMoney>
  );
}

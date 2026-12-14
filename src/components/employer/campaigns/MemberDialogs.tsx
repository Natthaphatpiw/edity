"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import type { Campaign, CampaignMember } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { costOf, type CampaignDetail } from "./model";

type Common = { campaign: Campaign; m: CampaignMember; onDone: (text: string) => void; onClose: () => void };
const nameOf = (m: CampaignMember) => m.creator?.name ?? "ครีเอเตอร์คนนี้";

function useSend(onDone: (text: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (call: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await call();
      onDone(done);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return { busy, error, setError, send };
}

/** hiring makes the order; with a pack it starts at once, otherwise it waits for the payment */
export function HireDialog({ campaign, m, pack, feePct, onDone, onClose }: Common & { pack?: CampaignDetail["pack"]; feePct: number }) {
  const { busy, error, send } = useSend(onDone);
  const price = m.price ?? campaign.budgetPerCreator;
  const cost = costOf(price, campaign.editableHandoff, feePct);
  return (
    <Modal
      title={`จ้าง ${nameOf(m)}`}
      sub={
        pack
          ? `ใช้ 1 คลิปจากแพ็ก เหลือ ${pack.clipsTotal - pack.clipsUsed} จาก ${pack.clipsTotal} คลิป งานเริ่มทันทีหลังกดจ้าง`
          : m.creator?.demo
            ? "งานซ้อมกับครีเอเตอร์ตัวอย่าง ไม่มีเงินจริง กดซ้อมจ่ายได้ในห้องงาน"
            : "สร้างห้องงานให้ทันที ครีเอเตอร์เริ่มงานเมื่อคุณชำระเงินเข้า Safe Pay"
      }
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังไม่จ้าง
          </Button>
          <Button disabled={busy} onClick={() => void send(() => api(`/v1/employer/campaigns/${campaign.id}/members/${m.id}/hire`, { method: "POST" }), `จ้าง ${nameOf(m)} แล้ว`)}>
            {busy ? "กำลังจ้าง" : "ยืนยันจ้าง"}
          </Button>
        </>
      }
    >
      {!pack && (
        <dl className="grid grid-cols-1 gap-1 text-base">
          <Row k={m.price !== undefined && m.price !== campaign.budgetPerCreator ? "ราคาที่ครีเอเตอร์เสนอ" : "ค่าจ้าง"} v={baht(price)} />
          {cost.handoff > 0 && <Row k="ไฟล์โปรเจกต์" v={baht(cost.handoff)} />}
          <Row k={`ค่าบริการ ${feePct}%`} v={baht(cost.fee)} />
          <div className="mt-1 flex justify-between gap-4 border-t border-line-2 pt-2 font-semibold">
            <dt>ยอดที่ต้องชำระ</dt>
            <dd className="tnum">{baht(cost.total)}</dd>
          </div>
        </dl>
      )}
      {error && <Problem className="mt-4">{error}</Problem>}
    </Modal>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-4">
    <dt className="text-ink-2">{k}</dt>
    <dd className="tnum">{v}</dd>
  </div>
);

export function RemoveDialog({ campaign, m, onDone, onClose }: Common) {
  const { busy, error, send } = useSend(onDone);
  return (
    <Modal
      title={`เอา ${nameOf(m)} ออกจากแคมเปญ`}
      sub={m.status === "invited" ? "คำชวนจะถูกยกเลิก ชวนใหม่ภายหลังได้" : "จะหายจากตารางนี้ ชวนใหม่ภายหลังได้"}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            เก็บไว้
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void send(() => api(`/v1/employer/campaigns/${campaign.id}/members/${m.id}`, { method: "DELETE" }), `เอา ${nameOf(m)} ออกแล้ว`)}>
            {busy ? "กำลังเอาออก" : "เอาออก"}
          </Button>
        </>
      }
    >
      {error && <Problem>{error}</Problem>}
    </Modal>
  );
}

/** the parcel of one creator; the carrier is whatever the employer used */
export function TrackingDialog({ m, onDone, onClose }: Omit<Common, "campaign">) {
  const { busy, error, setError, send } = useSend(onDone);
  const [no, setNo] = useState(m.order?.trackingNo ?? "");
  const [carrier, setCarrier] = useState(m.order?.carrier ?? "");
  const save = () => {
    if (!no.trim()) return setError("ใส่เลขพัสดุก่อนบันทึก");
    void send(() => api(`/v1/market/orders/${m.order!.id}/actions`, { body: { action: "set_tracking", trackingNo: no.trim(), carrier: carrier.trim() } }), `บันทึกเลขพัสดุของ ${nameOf(m)} แล้ว`);
  };
  return (
    <Modal
      title="เลขพัสดุสินค้า"
      sub={`ส่งให้ ${nameOf(m)} ครีเอเตอร์เห็นเลขนี้ในห้องงาน`}
      onClose={onClose}
      busy={busy}
      footer={
        <Button onClick={save} disabled={busy}>
          {busy ? "กำลังบันทึก" : "บันทึก"}
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <Field label="เลขพัสดุ">
          <input value={no} onChange={(e) => setNo(e.target.value)} maxLength={60} autoComplete="off" className={inputClass} />
        </Field>
        <Field label="ส่งกับขนส่งเจ้าไหน" optional>
          <input value={carrier} onChange={(e) => setCarrier(e.target.value)} maxLength={40} placeholder="เช่น ไปรษณีย์ไทย" className={inputClass} />
        </Field>
        {error && <Problem>{error}</Problem>}
      </div>
    </Modal>
  );
}

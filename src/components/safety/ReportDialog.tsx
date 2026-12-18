"use client";

import { useId, useState } from "react";
import { api } from "@/lib/api/client";
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportAnswer, type ReportReason, type ReportRequest, type ReportTarget } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Switch, areaClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { BLOCKED_HREF, BLOCK_MEANS } from "./BlockDialog";
import type { Person } from "./SafetyMenu";

export interface Reportable {
  target: ReportTarget;
  id: string;
  /** the order whose chat it is in: needed for a message, useful for a person met there */
  orderId?: string;
  /** what is being reported, in the reader's words: a name, a title, the message itself */
  name: string;
}

const TITLE: Record<ReportTarget, string> = {
  user: "รายงานผู้ใช้",
  message: "รายงานข้อความ",
  job: "รายงานประกาศงาน",
  service: "รายงานบริการ",
  review: "รายงานรีวิว",
};
  template: "รายงานเทมเพลต",
  style_pack: "รายงาน Style Pack",

export function ReportDialog({ what, person, onClose, onBlocked }: { what: Reportable; person?: Person; onClose: () => void; onBlocked?: () => void }) {
  const group = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<ReportAnswer | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const send = async () => {
    if (!reason) return setErr("เลือกเหตุผลก่อนส่ง");
    setBusy(true);
    setErr(null);
    try {
      const body: ReportRequest = { target: what.target, id: what.id, orderId: what.orderId, reason, note: note.trim() || undefined, block: block || undefined };
      setSent(await api<ReportAnswer>("/v1/safety/reports", { body }));
    } catch (e) {
      setErr(`ส่งรายงานไม่สำเร็จ ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  const leave = () => {
    onClose();
    if (sent?.blocked) onBlocked?.();
  };

  if (sent)
    return (
      <Modal
        title="ได้รับรายงานแล้ว"
        onClose={leave}
        footer={
          <>
            {sent.blocked && (
              <ButtonLink href={BLOCKED_HREF} variant="quiet">
                ดูคนที่บล็อกไว้
              </ButtonLink>
            )}
            <Button onClick={leave}>เสร็จแล้ว</Button>
          </>
        }
      >
        <p className="text-base text-n-700">
          ขอบคุณที่บอก ทีมงาน Edity จะตรวจเรื่องนี้ และไม่บอกอีกฝ่ายว่าใครเป็นคนรายงาน
          {sent.blocked && person && <span className="mt-2 block">คุณบล็อก {person.name} แล้วด้วย เลิกบล็อกได้ทุกเมื่อในตั้งค่าบัญชี</span>}
        </p>
      </Modal>
    );
  return (
    <Modal
      title={TITLE[what.target]}
      sub={<span className="line-clamp-2 break-words">{what.name}</span>}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังก่อน
          </Button>
          <Button onClick={() => void send()} disabled={busy || !reason}>
            {busy ? "กำลังส่ง…" : "ส่งรายงาน"}
          </Button>
        </>
      }
    >
      <fieldset disabled={busy}>
        <legend className="text-base font-medium">เกิดอะไรขึ้น</legend>
        <div className="mt-1 divide-y divide-line-2">
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((k) => (
            <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-base">
              <input type="radio" name={group} value={k} checked={reason === k} onChange={() => setReason(k)} className="size-5 shrink-0 accent-ink" />
              {REPORT_REASONS[k]}
            </label>
          ))}
        </div>
      </fieldset>
      {person && (
        <div className="mt-2 rounded-2xl bg-n-100 px-4 py-2">
          <Switch checked={block} onChange={setBlock} disabled={busy} label={`บล็อก ${person.name} ด้วย`} sub={BLOCK_MEANS} />
        </div>
      )}
      <Field label="เล่าเพิ่มให้ทีมงานฟัง" optional className="mt-4">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={REPORT_NOTE_MAX} disabled={busy} placeholder="เกิดเมื่อไร เขาพูดหรือทำอะไร" className={areaClass} />
      </Field>
      <Problem className="mt-4">{err}</Problem>
    </Modal>
  );
}

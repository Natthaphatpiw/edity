"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Modal, Problem } from "@/components/workspace/Modal";
import type { Person } from "./SafetyMenu";
import { because, useSubmit } from "@/lib/util/use-submit";

/** what a block does, said the same way before it, in a report and in the settings */
export const BLOCK_MEANS = "คุณสองคนจะไม่เห็นโปรไฟล์ บริการ ประกาศงาน และข้อเสนอของกัน และทักแชตหากันไม่ได้";

/** the settings page that lists who is blocked */
export const BLOCKED_HREF = "/account/settings/blocked";

export function BlockDialog({ person, onClose, onBlocked }: { person: Person; onClose: () => void; onBlocked?: () => void }) {
  const { busy, error: err, run } = useSubmit();
  const [done, setDone] = useState(false);
  const block = async () => {
    await run(async () => {
      await api("/v1/safety/blocks", { body: { id: person.id } }).catch(because("บล็อกไม่สำเร็จ"));
      setDone(true);
    });
  };
  const leave = () => {
    onClose();
    if (done) onBlocked?.();
  };

  if (done)
    return (
      <Modal
        title={`บล็อก ${person.name} แล้ว`}
        onClose={leave}
        footer={
          <>
            <ButtonLink href={BLOCKED_HREF} variant="quiet">
              ดูคนที่บล็อกไว้
            </ButtonLink>
            <Button onClick={leave}>เสร็จแล้ว</Button>
          </>
        }
      >
        <p className="text-base text-n-700">เราไม่แจ้งให้อีกฝ่ายรู้ เลิกบล็อกได้ทุกเมื่อในตั้งค่าบัญชี</p>
      </Modal>
    );
  return (
    <Modal
      title={`บล็อก ${person.name}`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยังก่อน
          </Button>
          <Button variant="delete" onClick={() => void block()} busy={busy}>
            บล็อก
          </Button>
        </>
      }
    >
      <ul className="list-disc space-y-1.5 pl-5 text-base text-n-700">
        <li>{BLOCK_MEANS}</li>
        <li>งานที่จ่ายเงินแล้วยังทำต่อจนจบได้ ส่งงานและแจ้งปัญหาได้ตามเดิม</li>
        <li>เราไม่แจ้งให้อีกฝ่ายรู้ และคุณเลิกบล็อกได้ในตั้งค่าบัญชี</li>
      </ul>
      <Problem className="mt-4">{err}</Problem>
    </Modal>
  );
}

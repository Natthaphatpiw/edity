"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";

const WORD = "ลบบัญชี";

/** the last card of the security settings */
export function DeleteAccount() {
  const signOut = useSession((s) => s.signOut);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");

  const close = () => {
    setOpen(false);
    setWord("");
    setErr("");
  };
  const remove = async () => {
    setBusy(true);
    setErr("");
    try {
      await api("/v1/me/delete", { body: { confirm: "DELETE" } });
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ลบบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง");
    }
    setBusy(false);
  };
  // a fresh page: nothing of the account stays in memory
  const leave = async () => {
    setBusy(true);
    await signOut();
    window.location.replace("/");
  };

  return (
    <Card className="mt-4 md:mt-5">
      <CardHead title="ลบบัญชี" sub="ลบโปรไฟล์ คลิปในคลัง และทุกอย่างที่ Edity จำไว้ กู้คืนไม่ได้" />
      <Button variant="danger" className="mt-4" onClick={() => setOpen(true)}>
        ลบบัญชี
      </Button>
      {open && done && (
        <Modal title="ลบบัญชีแล้ว" onClose={() => void leave()} busy={busy} footer={<Button onClick={() => void leave()} disabled={busy}>ไปหน้าแรก</Button>}>
          <p className="text-base">ออกจากระบบทุกอุปกรณ์แล้ว ถ้าอยากกลับมา ใช้อีเมลเดิมสมัครใหม่ได้</p>
        </Modal>
      )}
      {open && !done && (
        <Modal
          title="ลบบัญชีถาวร"
          onClose={close}
          busy={busy}
          footer={
            <>
              <Button variant="quiet" onClick={close} disabled={busy}>
                ไม่ลบ
              </Button>
              <Button variant="delete" onClick={() => void remove()} disabled={busy || word.trim() !== WORD}>
                {busy ? "กำลังลบ…" : "ลบบัญชีถาวร"}
              </Button>
            </>
          }
        >
          <ul className="list-disc space-y-1.5 pl-5 text-base">
            <li>โปรไฟล์ พอร์ต บริการ ประกาศงาน คลิปในคลัง แพลนเนอร์ เทมเพลต และสไตล์ของคุณถูกลบ</li>
            <li>เครดิตและแพ็กเกจที่เหลืออยู่ใช้ต่อไม่ได้</li>
            <li>งานที่จบแล้ว คลิปที่ส่งให้ผู้จ้าง และหลักฐานการเงินยังเก็บไว้ โดยไม่มีชื่อคุณ</li>
            <li>ใช้อีเมลเดิมสมัครใหม่ได้ แต่ไม่ได้เครดิตต้อนรับอีก</li>
          </ul>
          <Field label={`พิมพ์ “${WORD}” เพื่อยืนยัน`} className="mt-5">
            <input className={inputClass} value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={busy} />
          </Field>
          <Problem className="mt-3">{err}</Problem>
        </Modal>
      )}
    </Card>
  );
}

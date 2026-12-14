"use client";

/** A job agreed outside Edity, turned into a link the client can read, accept and pay. */
import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/api/client";
import type { DealInvite } from "@/lib/api/types";
import { FEES } from "@/lib/api/types";
import { baht, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, NumberInput, Switch, areaClass, focusFirstInvalid, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { AdRightsPicker, CopyButton } from "./shared";

/** the API's own limits */
const PRICE = { min: 300, max: 1_000_000 };

export const dealUrl = (token: string) => `${window.location.origin}/deal/${token}`;

/** a message the creator can paste into LINE as it is */
export const dealMessage = (d: DealInvite) =>
  [
    `สรุปงาน "${d.title}"`,
    `ราคา ${baht(d.price)} ส่งร่างแรกใน ${d.days} วัน แก้ได้ ${d.revisions} ครั้ง`,
    "อ่านรายละเอียดและกดรับงานได้ที่ลิงก์นี้ เงินพักไว้กับ Edity จนงานเสร็จ",
    dealUrl(d.token),
  ].join("\n");

export function DealForm({ onClose, onCreated }: { onClose: () => void; onCreated: (d: DealInvite) => void }) {
  const root = useRef<HTMLFormElement>(null);
  const [f, setF] = useState({
    clientName: "",
    title: "",
    price: "",
    days: "7",
    revisions: "2",
    deliverables: "คลิปแนวตั้ง 1 คลิป",
    note: "",
    termsText: "",
    sparkAdsDays: 0,
    editableHandoff: false,
    sendsProduct: false,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [made, setMade] = useState<DealInvite | null>(null);

  const price = Number(f.price) || 0;
  const fee = Math.round((price * FEES.byocPct) / 100);
  const handoff = f.editableHandoff;
  const items = f.deliverables
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const bad = {
    title: f.title.trim().length < 4 ? "ใส่ชื่องานอย่างน้อย 4 ตัวอักษร" : null,
    price: price < PRICE.min || price > PRICE.max ? `ราคาต้องอยู่ระหว่าง ${baht(PRICE.min)} ถึง ${baht(PRICE.max)}` : null,
    deliverables: !items.length ? "ใส่อย่างน้อย 1 ข้อ" : items.length > 8 ? "ใส่ได้ไม่เกิน 8 ข้อ" : null,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (bad.title || bad.price || bad.deliverables) return focusFirstInvalid(root.current);
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ deal: DealInvite }>("/v1/market/deals", {
        body: {
          clientName: f.clientName.trim(),
          title: f.title.trim(),
          price,
          days: Number(f.days) || 7,
          revisions: Number(f.revisions) || 0,
          deliverables: items,
          note: f.note.trim(),
          termsText: f.termsText.trim(),
          sparkAdsDays: f.sparkAdsDays,
          editableHandoff: f.editableHandoff,
          sendsProduct: f.sendsProduct,
        },
      });
      onCreated(r.deal);
      setMade(r.deal);
    } catch (er) {
      if (er instanceof ApiError && er.code === "profile") setNeedsProfile(true);
      setErr((er as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (made)
    return (
      <Modal title="ลิงก์พร้อมส่งให้ลูกค้า" sub={`ใช้ได้ถึง ${thDate(made.expiresAt)} ใครมีลิงก์นี้เปิดอ่านได้ คนแรกที่กดรับจะเป็นผู้จ้าง`} onClose={onClose}>
        <p className="break-all rounded-xl border border-line bg-n-50 px-4 py-3 text-base">{dealUrl(made.token)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={dealUrl(made.token)} label="คัดลอกลิงก์" variant="ink" />
          <CopyButton text={dealMessage(made)} label="คัดลอกพร้อมข้อความ" />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-ink-2">ลูกค้ากดรับและชำระเงินแล้ว งานจะขึ้นใน “งานที่กำลังทำ” หน้านี้ เริ่มถ่ายหลังเงินเข้า Safe Pay เท่านั้น</p>
      </Modal>
    );

  return (
    <Modal
      wide
      title="สร้างลิงก์งานให้ลูกค้าของคุณ"
      sub="คุยงานกันที่อื่นแล้ว ให้ลูกค้าอ่านข้อตกลง กดรับ และจ่ายผ่าน Safe Pay ในลิงก์เดียว"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={busy}>
            ยกเลิก
          </Button>
          <Button type="submit" form="deal-form" disabled={busy}>
            {busy ? "กำลังสร้าง…" : "สร้างลิงก์"}
          </Button>
        </>
      }
    >
      <form id="deal-form" ref={root} onSubmit={submit} noValidate className="grid grid-cols-1 gap-5">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="ชื่อแบรนด์หรือลูกค้า" optional>
            <input value={f.clientName} onChange={(e) => set("clientName", e.target.value)} maxLength={80} className={inputClass} />
          </Field>
          <Field label="งานอะไร" error={tried ? bad.title : null}>
            <input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={100} placeholder="เช่น รีวิวครีมกันแดดลง TikTok" aria-invalid={tried && !!bad.title} className={inputClass} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <Field label="ราคา" error={tried ? bad.price : null}>
            <NumberInput value={f.price} onChange={(v) => set("price", v)} suffix="บาท" placeholder="0" aria-invalid={tried && !!bad.price} />
          </Field>
          <Field label="ส่งร่างแรกใน">
            <NumberInput value={f.days} onChange={(v) => set("days", v === "" ? "" : String(Math.min(90, Number(v))))} suffix="วัน" placeholder="7" />
          </Field>
          <Field label="แก้ได้">
            <NumberInput value={f.revisions} onChange={(v) => set("revisions", v === "" ? "" : String(Math.min(10, Number(v))))} suffix="ครั้ง" placeholder="0" />
          </Field>
        </div>
        {price >= PRICE.min && (
          <div className="rounded-xl bg-n-50 px-4 py-3 text-sm leading-relaxed">
            <p>
              ลูกค้าจ่าย <b className="tnum font-semibold">{baht(price + (handoff ? FEES.editableHandoffThb : 0))}</b> คุณได้รับ{" "}
              <b className="tnum font-semibold">{baht(price - fee + (handoff ? FEES.editableHandoffCreatorThb : 0))}</b>
            </p>
            <p className="text-ink-2">
              หักค่าบริการ {FEES.byocPct}% เพราะเป็นลูกค้าที่คุณพามาเอง ถ้าเคยจ้างกันบน Edity มาก่อน จะคิดค่าบริการปกติ {FEES.creatorPct}% หรือ {FEES.creatorProPct}% สำหรับ Pro
            </p>
          </div>
        )}
        <Field label="สิ่งที่จะส่ง" hint="บรรทัดละ 1 ข้อ ไม่เกิน 8 ข้อ" error={tried ? bad.deliverables : null}>
          <textarea value={f.deliverables} onChange={(e) => set("deliverables", e.target.value)} rows={3} aria-invalid={tried && !!bad.deliverables} className={areaClass} />
        </Field>
        <AdRightsPicker value={f.sparkAdsDays} onChange={(v) => set("sparkAdsDays", v)} />
        <Switch checked={f.sendsProduct} onChange={(v) => set("sendsProduct", v)} label="ลูกค้าส่งสินค้าให้" sub="กำหนดส่งจะเริ่มนับตอนคุณกดว่าได้รับของ" />
        <Switch
          checked={f.editableHandoff}
          onChange={(v) => set("editableHandoff", v)}
          label={`ขายไฟล์โปรเจกต์ด้วย +${baht(FEES.editableHandoffThb)}`}
          sub={`ลูกค้าแก้ข้อความหรือราคาในคลิปเองได้ คุณได้รับเพิ่ม ${baht(FEES.editableHandoffCreatorThb)}`}
        />
        <Field label="รายละเอียดที่คุยกันไว้" optional count={`${f.note.length}/1000`}>
          <textarea value={f.note} onChange={(e) => set("note", e.target.value.slice(0, 1000))} rows={3} className={areaClass} />
        </Field>
        <Field label="ข้อตกลงเพิ่มเติม" optional hint="Edity ใส่ข้อตกลงมาตรฐาน 5 ข้อให้แล้ว ใส่เฉพาะที่ต่างออกไป" count={`${f.termsText.length}/2000`}>
          <textarea value={f.termsText} onChange={(e) => set("termsText", e.target.value.slice(0, 2000))} rows={2} className={areaClass} />
        </Field>
        <Problem>{err}</Problem>
        {needsProfile && (
          <ButtonLink href="/hub/profile" variant="line" className="justify-self-start">
            ไปสร้างโปรไฟล์
          </ButtonLink>
        )}
      </form>
    </Modal>
  );
}

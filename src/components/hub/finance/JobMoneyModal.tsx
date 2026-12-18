"use client";

/** One job's money: has it come in, was tax taken off, and the 50 ทวิ that proves it. */
import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/api/client";
import { uploadDocument } from "@/lib/api/media";
import { useSession } from "@/lib/api/session";
import type { PlannerItem } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, cn, thaiDay } from "@/lib/util/format";
import { Dropdown } from "@/components/workspace/form";
import { Button } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { Chips, Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { be, dayOf, whtOf } from "./money";
import { HoldButton } from "@/components/ui/HoldButton";

const RATES = [0, 1, 2, 3, 5];

export function JobMoneyModal({ item, isPro, onSaved, onClose }: { item: PlannerItem; isPro: boolean; onSaved: (it: PlannerItem) => void; onClose: () => void }) {
  const user = useSession((s) => s.user);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [pay, setPay] = useState(item.pay);
  const paid = pay === "paid";
  const [today] = useState(() => thaiDay(Date.now()));
  const [day, setDay] = useState(item.paidAt ? thaiDay(item.paidAt) : today);
  const [pct, setPct] = useState(item.whtPct ?? 0);
  const [year, setYear] = useState(item.taxYear ? String(item.taxYear) : "");
  const [doc, setDoc] = useState(item.taxDocUrl);
  const [busy, setBusy] = useState<"save" | "file" | "drop" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const wht = whtOf(item.amount, pct);
  const auto = Number((paid ? day : dayOf(item)).slice(0, 4));

  const askPro = () => openCheckout({ kind: "pro_plan", heading: "เก็บใบ 50 ทวิ ด้วย Edity Pro", sub: "แนบใบหักภาษีไว้กับงาน แยกตามปีภาษี เปิดดูได้ตอนยื่นภาษี" });
  const patch = async (body: Record<string, unknown>) => (await api<{ item: PlannerItem }>(`/v1/hub/planner/items/${item.id}`, { method: "PATCH", body })).item;
  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 402) askPro();
    setErr((e as Error).message);
  };

  const attach = async (f: File | undefined) => {
    if (!f || !user) return;
    setBusy("file");
    setErr(null);
    try {
      const saved = await patch({ taxDocUrl: await uploadDocument(f, user.id) });
      setDoc(saved.taxDocUrl);
      onSaved(saved);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const removeDoc = async () => {
    setBusy("drop");
    setErr(null);
    try {
      onSaved(await patch({ taxDocUrl: null }));
      setDoc(undefined);
      return true;
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    setBusy("save");
    setErr(null);
    try {
      onSaved(await patch({ pay, paidAt: paid ? `${day}T12:00:00+07:00` : null, whtPct: pct || null, taxYear: year ? Number(year) : null }));
      onClose();
    } catch (e) {
      fail(e);
      setBusy(null);
    }
  };

  return (
    <Modal
      title={item.title}
      sub={`${item.brand ? `${item.brand} ` : ""}ค่าจ้าง ${baht(item.amount)}`}
      onClose={onClose}
      busy={busy !== null}
      footer={
        <>
          <Button variant="line" onClick={onClose} disabled={busy !== null}>
            ปิด
          </Button>
          <Button onClick={() => void save()} busy={busy === "save"} disabled={paid && !day}>
            บันทึก
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6">
        <div>
          <p className="text-sm font-medium">เงินเข้าหรือยัง</p>
          <div className="mt-2">
            <Chips
              single
              label="สถานะเงิน"
              options={[
                // a request from the media kit arrives with a budget but nothing agreed
                ["none", "ยังไม่ตกลงกัน"],
                ["waiting", "รอโอน"],
                ["paid", "ได้รับแล้ว"],
              ] as const}
              value={[pay]}
              onChange={(v) => setPay(v[0])}
            />
          </div>
          {paid && (
            <Field label="วันที่ได้รับเงิน" hint="รายได้นับเข้าปีของวันที่ได้รับเงิน" className="mt-4 max-w-[240px]">
              <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className={cn(inputClass, "tnum")} />
            </Field>
          )}
        </div>

        <div>
          <p className="text-sm font-medium">ลูกค้าหักภาษี ณ ที่จ่ายกี่เปอร์เซ็นต์</p>
          <p className="mt-0.5 text-sm text-ink-2">ดูจากยอดที่โอนมาจริงหรือใบ 50 ทวิ ลูกค้าบุคคลธรรมดามักไม่หัก</p>
          <div className="mt-2">
            <Chips single label="ภาษีหัก ณ ที่จ่าย" options={RATES.map((r) => [String(r), r ? `${r}%` : "ไม่หัก"] as const)} value={[String(pct)]} onChange={(v) => setPct(Number(v[0]))} />
          </div>
          {pct > 0 && (
            <p className="tnum mt-3 flex flex-wrap items-baseline justify-between gap-x-4 rounded-2xl bg-n-100 px-4 py-3">
              <span className="text-sm text-ink-2">ถูกหัก {baht(wht)}</span>
              <span>
                <span className="text-sm text-ink-2">รับสุทธิ</span> <span className="text-lg font-semibold">{baht(item.amount - wht)}</span>
              </span>
            </p>
          )}
        </div>

        <div>
          <p className="text-sm font-medium">ใบ 50 ทวิ</p>
          <p className="mt-0.5 text-sm text-ink-2">หนังสือรับรองที่ลูกค้าออกให้เมื่อหักภาษี ใช้ตอนยื่นภาษีเพื่อขอเครดิตหรือขอคืน</p>
          <input ref={file} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => (void attach(e.target.files?.[0]), (e.target.value = ""))} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {doc && (
              <a href={doc} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 pr-2 text-sm font-medium text-sky-deep hover:text-ink hover:underline">
                <Duo name="receipt" size={18} /> เปิดใบ 50 ทวิ
              </a>
            )}
            <Button size="sm" variant="line" busy={busy === "file"} disabled={busy !== null} onClick={() => (isPro ? file.current?.click() : askPro())}>
              <Duo name="upload" size={18} /> {doc ? "เปลี่ยนไฟล์" : "แนบไฟล์"}
            </Button>
            {doc && (
              <HoldButton variant="quiet" busy={busy === "drop"} error={err} disabled={busy !== null} onConfirm={removeDoc} ask={{ title: "เอาใบ 50 ทวิ ออก", text: "ไฟล์จะไม่อยู่กับงานนี้แล้ว ถ้าต้องใช้อีกต้องแนบใหม่", yes: "เอาออก" }}>
                กดค้างเพื่อเอาออก
              </HoldButton>
            )}
          </div>
          {!isPro && !doc && <p className="mt-2 text-sm text-ink-2">การเก็บใบ 50 ทวิ เป็นส่วนหนึ่งของแพ็กเกจ Pro</p>}
        </div>

        <Field label="นับเข้าปีภาษี" hint="ปกติใช้ปีที่ได้รับเงิน เปลี่ยนเฉพาะเมื่อใบ 50 ทวิ ระบุปีอื่น" className="max-w-[280px]">
          <Dropdown
            value={year}
            onChange={setYear}
            className="tnum"
            options={[
              ["", `ตามวันที่ได้รับเงิน (${be(auto)})`],
              ...[auto + 1, auto, auto - 1, auto - 2].map((y) => [String(y), String(be(y))] as const),
              ...(year && ![auto + 1, auto, auto - 1, auto - 2].includes(Number(year)) ? [[year, String(be(Number(year)))] as const] : []),
            ]}
          />
        </Field>
        {err && <Problem>{err}</Problem>}
      </div>
    </Modal>
  );
}

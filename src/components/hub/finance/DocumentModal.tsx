"use client";

/**
 * Quotation, invoice and receipt for one job. What is typed here (client, number, tax) is saved on
 * the job, so the next paper starts from it.
 */
import { useState } from "react";
import { Printer } from "lucide-react";
import { api } from "@/lib/api/client";
import type { CreatorTaxInfo, PlannerItem } from "@/lib/api/types";
import { Dropdown } from "@/components/workspace/form";
import { Button } from "@/components/ui/Button";
import { areaClass, Chips, Field, inputClass, Switch } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { cn } from "@/lib/util/format";
import { addDays, dayOf, DOC, defaultDocNo, longDate, thaiDay, whtOf, type DocKind } from "./money";
import { Paper, PrintOnly, type PaperData } from "./Paper";

const KINDS = Object.keys(DOC) as DocKind[];

export function DocumentModal({ item, tax, onSaved, onClose, onPaid, onFillTax }: { item: PlannerItem; tax: CreatorTaxInfo; onSaved: (it: PlannerItem) => void; onClose: () => void; onPaid: () => void; onFillTax: () => void }) {
  const paid = item.pay === "paid";
  const [kind, setKind] = useState<DocKind>(paid ? "receipt" : item.status === "posted" ? "invoice" : "quotation");
  const [f, setF] = useState({
    no: item.invoiceNo || defaultDocNo(item),
    name: item.brand,
    taxId: item.clientTaxId ?? "",
    address: item.clientAddress ?? "",
    detail: "",
    days: "15",
    withhold: (item.whtPct ?? 0) > 0,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const [today] = useState(() => thaiDay(Date.now()));
  const pct = f.withhold ? (item.whtPct || 3) : 0;
  const date = kind === "receipt" ? dayOf(item) : today;
  const d: PaperData = {
    kind,
    no: `${DOC[kind].prefix}${f.no.trim()}`,
    date,
    ...(kind === "receipt" ? {} : { until: addDays(today, Number(f.days)) }),
    from: tax,
    client: { name: f.name.trim() || "ลูกค้า", taxId: f.taxId.trim(), address: f.address.trim() },
    title: item.title,
    detail: f.detail.trim(),
    amount: item.amount,
    whtPct: pct,
    wht: whtOf(item.amount, pct),
  };
  const blocked = kind === "receipt" && !paid;

  const print = async () => {
    setBusy(true);
    setErr(null);
    try {
      // the server keeps it first: a paper that went out always has its number and tax on the job
      const { item: saved } = await api<{ item: PlannerItem }>(`/v1/hub/planner/items/${item.id}`, {
        method: "PATCH",
        body: { invoiceNo: f.no.trim(), brand: f.name.trim(), clientTaxId: f.taxId.trim(), clientAddress: f.address.trim(), whtPct: pct || null },
      });
      onSaved(saved);
      // the browser names the PDF after the page
      const was = document.title;
      document.title = `${DOC[kind].name} ${d.no}`;
      window.addEventListener("afterprint", () => (document.title = was), { once: true });
      window.print();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      wide
      title={`เอกสารของงาน ${item.title}`}
      onClose={onClose}
      className="sm:max-w-[1080px]"
      footer={
        <>
          {err && <Problem className="mr-auto">{err}</Problem>}
          <Button variant="line" onClick={onClose}>
            ปิด
          </Button>
          <Button disabled={busy || blocked || !tax.fullName || !f.no.trim()} onClick={() => void print()}>
            <Printer size={17} /> {busy ? "กำลังเตรียม…" : "พิมพ์หรือบันทึก PDF"}
          </Button>
        </>
      }
    >
      <Chips single label="ชนิดเอกสาร" options={KINDS.map((k) => [k, DOC[k].name] as const)} value={[kind]} onChange={(v) => setKind(v[0])} />
      <div className="mt-5 grid gap-x-8 gap-y-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="grid grid-cols-1 content-start gap-4">
          <Field label="ชื่อลูกค้า" hint="ชื่อบริษัทหรือร้านที่ให้ออกเอกสาร">
            <input value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} className={inputClass} />
          </Field>
          <Field label="เลขประจำตัวผู้เสียภาษีของลูกค้า" optional>
            <input value={f.taxId} onChange={(e) => set({ taxId: e.target.value.replace(/[^\d -]/g, "") })} maxLength={20} inputMode="numeric" className={cn(inputClass, "tnum")} />
          </Field>
          <Field label="ที่อยู่ลูกค้า" optional>
            <textarea value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={300} rows={2} className={areaClass} />
          </Field>
          <Field label="รายละเอียดใต้ชื่องาน" optional hint="เช่น คลิป 1 ชิ้น ลง TikTok ใช้ยิงแอดได้ 30 วัน">
            <textarea value={f.detail} onChange={(e) => set({ detail: e.target.value })} maxLength={400} rows={2} className={areaClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="เลขที่เอกสาร">
              <input value={f.no} onChange={(e) => set({ no: e.target.value })} maxLength={40} className={cn(inputClass, "tnum")} />
            </Field>
            {kind !== "receipt" && (
              <Field label={kind === "quotation" ? "ยืนราคา" : "ให้เวลาชำระ"}>
                <Dropdown value={f.days} onChange={(days) => set({ days })} options={[7, 15, 30, 45, 60].map((n) => [String(n), `${n} วัน`] as const)} />
              </Field>
            )}
          </div>
          <Switch
            checked={f.withhold}
            onChange={(v) => set({ withhold: v })}
            label={`ลูกค้าหักภาษี ณ ที่จ่าย ${item.whtPct || 3}%`}
            sub="ลูกค้าที่เป็นบริษัทมักหักไว้แล้วออกใบ 50 ทวิให้คุณ ถ้าไม่แน่ใจ ถามลูกค้าก่อน"
          />
        </div>

        <div className="min-w-0">
          {!tax.fullName && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-warn-tint px-4 py-3 text-sm">
              <span className="min-w-0 flex-1">ใส่ชื่อของคุณก่อน เอกสารจึงมีชื่อผู้ออก</span>
              <Button size="sm" variant="line" className="!bg-white hover:!bg-n-50" onClick={onFillTax}>
                ใส่ข้อมูลผู้ออกเอกสาร
              </Button>
            </div>
          )}
          {blocked ? (
            <div className="rounded-2xl bg-n-100 px-5 py-12 text-center">
              <p className="text-lg font-semibold">ใบเสร็จออกได้เมื่อได้รับเงินแล้ว</p>
              <p className="mx-auto mt-1 max-w-[40ch] text-sm text-ink-2">งานนี้ยังไม่ได้รับเงิน บันทึกวันที่ได้รับเงินก่อน ใบเสร็จจะใช้วันนั้น</p>
              <Button className="mt-4" size="sm" onClick={onPaid}>
                บันทึกว่าได้รับเงินแล้ว
              </Button>
            </div>
          ) : (
            <>
              {/* the sheet lies on a grey desk: what is white here is what comes out of the printer */}
              <div className="rounded-2xl bg-n-100 p-2.5 sm:p-5">
                <div className="bg-white p-5 shadow-note sm:p-8">
                  <Paper d={d} />
                </div>
              </div>
              {kind === "invoice" && !tax.promptPayId && !tax.bankAccount && (
                <p className="mt-3 text-sm text-ink-2">
                  ยังไม่มีช่องทางรับเงินในใบนี้{" "}
                  <button type="button" onClick={onFillTax} className="min-h-11 font-medium text-sky-deep hover:text-ink hover:underline">
                    ใส่พร้อมเพย์หรือเลขบัญชี
                  </button>
                </p>
              )}
              {kind === "receipt" && <p className="mt-3 text-sm text-ink-2">วันที่ในใบเสร็จคือวันที่ได้รับเงิน {longDate(date)}</p>}
            </>
          )}
        </div>
      </div>
      {!blocked && (
        <PrintOnly>
          <Paper d={d} />
        </PrintOnly>
      )}
    </Modal>
  );
}

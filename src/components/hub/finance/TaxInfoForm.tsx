"use client";

/** Who issues the papers and where clients (and Edity) send the money. */
import { useState } from "react";
import { api } from "@/lib/api/client";
import type { CreatorTaxInfo } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { areaClass, Field, inputClass, SaveNote, focusFirstInvalid } from "@/components/workspace/form";
import { useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";

const digits = (s: string) => s.replace(/\D/g, "");

export function TaxInfoForm({ first, onSaved }: { first: CreatorTaxInfo; onSaved: (t: CreatorTaxInfo) => void }) {
  const [f, setF] = useState(first);
  const submit = useSubmit();
  const set = (p: Partial<CreatorTaxInfo>) => setF((x) => ({ ...x, ...p }));
  const c = useChecks({
    taxId: !!f.taxId && digits(f.taxId).length !== 13 && "ต้องมี 13 หลัก",
    promptPayId: !!f.promptPayId && !/^(0\d{9}|\d{13}|\d{15})$/.test(digits(f.promptPayId)) && "ใส่เบอร์มือถือ 10 หลัก หรือเลข 13 หลัก",
  });
  const save = () =>
    submit.run(async () => {
      const { taxInfo } = await api<{ taxInfo: CreatorTaxInfo }>("/v1/hub/finance/tax-info", { method: "PUT", body: f });
      setF(taxInfo);
      onSaved(taxInfo);
    });
  return (
    <form
      className="grid grid-cols-1 gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        c.showAll();
        if (!c.ok) return focusFirstInvalid(e.currentTarget);
        void save();
      }}
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="ชื่อ นามสกุล หรือชื่อบริษัท" hint="ตรงกับบัตรประชาชนหรือทะเบียนบริษัท">
          <input value={f.fullName} onChange={(e) => set({ fullName: e.target.value })} maxLength={120} className={inputClass} autoComplete="name" />
        </Field>
        <Field label="เลขประจำตัวผู้เสียภาษี" hint="บุคคลธรรมดาใช้เลขบัตรประชาชน 13 หลัก" optional {...c.field("taxId")}>
          <input {...c.input("taxId")} value={f.taxId} onChange={(e) => set({ taxId: e.target.value.replace(/[^\d -]/g, "") })} maxLength={20} inputMode="numeric" className={cn(inputClass, "tnum")} autoComplete="off" />
        </Field>
      </div>
      <Field label="ที่อยู่" optional>
        <textarea value={f.address} onChange={(e) => set({ address: e.target.value })} maxLength={300} rows={2} className={areaClass} autoComplete="street-address" />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Field label="พร้อมเพย์" hint="ใช้ทำ QR ในใบแจ้งหนี้" optional {...c.field("promptPayId")}>
          <input {...c.input("promptPayId")} value={f.promptPayId} onChange={(e) => set({ promptPayId: e.target.value.replace(/[^\d -]/g, "") })} maxLength={20} inputMode="numeric" className={cn(inputClass, "tnum")} autoComplete="off" />
        </Field>
        <Field label="ธนาคาร" hint="เช่น กสิกรไทย" optional>
          <input value={f.bankName} onChange={(e) => set({ bankName: e.target.value })} maxLength={60} className={inputClass} />
        </Field>
        <Field label="เลขที่บัญชี" hint="ชื่อบัญชีต้องตรงกับชื่อด้านบน" optional>
          <input value={f.bankAccount} onChange={(e) => set({ bankAccount: e.target.value.replace(/[^\d -]/g, "") })} maxLength={40} inputMode="numeric" className={cn(inputClass, "tnum")} autoComplete="off" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="line" {...submit.button}>
          บันทึก
        </Button>
        <SaveNote beside state={submit.note} error={submit.error} />
      </div>
    </form>
  );
}

"use client";

/** A brand asks for a quote. It lands in the creator's planner as a new deal. */
import { useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { Button } from "@/components/ui/Button";
import { badContact, useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";
import { areaClass, Field, focusFirstInvalid, inputClass, NumberInput } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";

export function InquiryForm({ handle, name, onClose }: { handle: string; name: string; onClose: () => void }) {
  const [f, setF] = useState({ brandName: "", contact: "", budget: "", message: "", website: "" });
  const form = useRef<HTMLFormElement>(null);
  const [sent, setSent] = useState(false);
  const submit = useSubmit();
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const c = useChecks({
    brandName: f.brandName.trim().length < 2 && "ใส่ชื่อแบรนด์หรือร้าน",
    contact: f.contact.trim().length < 4 ? "ใส่ช่องทางติดต่อกลับ" : badContact(f.contact),
  });

  const send = async () => {
    c.showAll();
    if (!c.ok) return focusFirstInvalid(form.current);
    if (await submit.run(() => api(`/v1/mediakit/${encodeURIComponent(handle)}/inquire`, { body: { ...f, budget: Number(f.budget) || 0 } }), "leave")) setSent(true);
  };

  if (sent)
    return (
      <Modal title="ส่งให้ครีเอเตอร์แล้ว" onClose={onClose}>
        <p className="text-base">
          {name} จะติดต่อกลับทาง {f.contact.trim()}
        </p>
        <Button className="mt-5 w-full" onClick={onClose}>
          ปิด
        </Button>
      </Modal>
    );
  return (
    <Modal title={`ขอใบเสนอราคาจาก ${name}`} sub="บอกสั้น ๆ ว่าอยากได้อะไร ครีเอเตอร์จะติดต่อกลับเอง" onClose={onClose} busy={submit.busy}>
      <form
        ref={form}
        className="grid grid-cols-1 gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Field label="ชื่อแบรนด์หรือร้าน" {...c.field("brandName")}>
          <input {...c.input("brandName")} value={f.brandName} onChange={(e) => set({ brandName: e.target.value })} maxLength={80} autoComplete="organization" className={inputClass} />
        </Field>
        <Field label="ติดต่อกลับทางไหน" hint="LINE ID เบอร์โทร หรืออีเมล" {...c.field("contact")}>
          <input {...c.input("contact")} value={f.contact} onChange={(e) => set({ contact: e.target.value })} maxLength={120} autoCapitalize="none" className={inputClass} />
        </Field>
        <Field label="งบประมาณ" optional>
          <NumberInput value={f.budget} onChange={(v) => set({ budget: v })} suffix="บาท" />
        </Field>
        <Field label="อยากได้คลิปแบบไหน" hint="สินค้าอะไร กี่คลิป อยากลงเมื่อไร" optional>
          <textarea value={f.message} onChange={(e) => set({ message: e.target.value })} maxLength={1000} rows={4} className={areaClass} />
        </Field>
        {/* not for people: a script that fills in every field gives itself away here */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            เว็บไซต์
            <input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(e) => set({ website: e.target.value })} />
          </label>
        </div>
        <Problem>{submit.error}</Problem>
        <Button type="submit" size="lg" {...submit.button}>
          ส่งคำขอ
        </Button>
      </form>
    </Modal>
  );
}

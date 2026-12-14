"use client";

/** Work that is up but not paid, 15 and 30 days on, with a message ready to send. */
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { CreatorTaxInfo, PlannerItem } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { areaClass, Chips } from "@/components/workspace/form";
import { Modal } from "@/components/workspace/Modal";
import { daysLate, reminder } from "./money";
import { Facts } from "@/components/ui/Facts";

export function LatePayments({ items, tax, onOpen }: { items: PlannerItem[]; tax: CreatorTaxInfo; onOpen: (it: PlannerItem) => void }) {
  const [now] = useState(() => Date.now());
  const [asking, setAsking] = useState<PlannerItem | null>(null);
  if (!items.length) return null;
  const total = items.reduce((s, it) => s + it.amount, 0);
  return (
    <section aria-labelledby="late-h" className="mt-8 rounded-2xl bg-warn-tint px-4 py-4 sm:px-5">
      <h2 id="late-h" className="text-lg font-bold">
        ลงคลิปแล้วเกิน 15 วัน ยังไม่ได้เงิน
      </h2>
      <p className="tnum mt-0.5 text-sm text-ink-2">
        {items.length} งาน รวม {baht(total)} นับทุกปี
      </p>
      <ul className="mt-3 divide-y divide-ink/10">
        {items.map((it) => (
          <li key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <span className="min-w-0 flex-1 basis-[220px]">
              <span className="block truncate text-base font-medium">{it.title}</span>
              <Facts as="span" className="tnum text-sm text-ink-2">
                {it.brand}
                {baht(it.amount)}
                {`${daysLate(it, now)} วันแล้ว`}
              </Facts>
            </span>
            <span className="flex gap-2">
              <Button size="sm" variant="line" onClick={() => setAsking(it)}>
                ข้อความตามเงิน
              </Button>
              <Button size="sm" variant="quiet" onClick={() => onOpen(it)}>
                ได้เงินแล้ว
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {asking && <Reminder item={asking} days={daysLate(asking, now)} tax={tax} onClose={() => setAsking(null)} />}
    </section>
  );
}

function Reminder({ item, days, tax, onClose }: { item: PlannerItem; days: number; tax: CreatorTaxInfo; onClose: () => void }) {
  const [end, setEnd] = useState<"ครับ" | "ค่ะ">("ค่ะ");
  const [text, setText] = useState(() => reminder(item, days, "ค่ะ", tax));
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // the browser refused: the text is selected so it can be copied by hand
      document.querySelector<HTMLTextAreaElement>("#remind-text")?.select();
    }
  };
  return (
    <Modal
      title="ข้อความตามเงิน"
      sub={item.clientContact ? `ส่งให้ลูกค้าทาง ${item.clientContact}` : "แก้ให้เป็นคำของคุณเองก่อนส่งได้"}
      onClose={onClose}
      footer={
        <Button onClick={() => void copy()}>
          {copied ? <Check size={17} /> : <Copy size={17} />} {copied ? "คัดลอกแล้ว" : "คัดลอกข้อความ"}
        </Button>
      }
    >
      <Chips
        single
        label="คำลงท้าย"
        options={[
          ["ค่ะ", "ลงท้าย ค่ะ"],
          ["ครับ", "ลงท้าย ครับ"],
        ] as const}
        value={[end]}
        onChange={(v) => {
          setEnd(v[0]);
          setText(reminder(item, days, v[0], tax));
          setCopied(false);
        }}
      />
      <textarea
        id="remind-text"
        aria-label="ข้อความตามเงิน"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setCopied(false);
        }}
        rows={8}
        className={`${areaClass} mt-4`}
      />
    </Modal>
  );
}

"use client";

/** Work that is up but not paid, 15 and 30 days on, with a message ready to send. */
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { CreatorTaxInfo, PlannerItem } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { areaClass, Chips } from "@/components/workspace/form";
import { Modal } from "@/components/workspace/Modal";
import { Card, CardHead, Tag } from "@/components/ui/Card";
import { daysLate, reminder } from "./money";

export function LatePayments({ items, tax, onOpen }: { items: PlannerItem[]; tax: CreatorTaxInfo; onOpen: (it: PlannerItem) => void }) {
  const [now] = useState(() => Date.now());
  const [asking, setAsking] = useState<PlannerItem | null>(null);
  if (!items.length) return null;
  const total = items.reduce((s, it) => s + it.amount, 0);
  return (
    <Card aria-labelledby="late-h">
      <CardHead
        id="late-h"
        title="ลงคลิปแล้วเกิน 15 วัน ยังไม่ได้เงิน"
        sub={
          <span className="tnum">
            {items.length} งาน รวม {baht(total)} นับทุกปี
          </span>
        }
      />
      <ul className="mt-2 divide-y divide-line-2">
        {items.map((it) => (
          <li key={it.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2.5 py-3.5 last:pb-0 sm:grid-cols-[minmax(0,1fr)_6.5rem_auto]">
            <span className="min-w-0">
              <span className="line-clamp-2 font-medium">{it.title}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-2">
                {it.brand}
                <Tag tone="bad" className="tnum">{`${daysLate(it, now)} วันแล้ว`}</Tag>
              </span>
            </span>
            <span className="tnum self-start text-right text-lg font-semibold sm:self-center">{baht(it.amount)}</span>
            <span className="col-span-2 flex gap-2 max-sm:[&>*]:flex-1 sm:col-span-1">
              <Button size="sm" variant="line" onClick={() => setAsking(it)}>
                ข้อความตามเงิน
              </Button>
              <Button size="sm" variant="line" onClick={() => onOpen(it)}>
                ได้เงินแล้ว
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {asking && <Reminder item={asking} days={daysLate(asking, now)} tax={tax} onClose={() => setAsking(null)} />}
    </Card>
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

import { Card, Tag } from "@/components/ui/Card";
import { SampleTag } from "@/components/ui/Marks";

/** an example of the campaign table, marked as one; the tones are the ones the real table uses */
const ROWS: [name: string, state: string, tone: "sky" | "plain" | "good"][] = [
  ["ครีเอเตอร์ ก", "ส่งร่างแล้ว รอคุณตรวจ", "sky"],
  ["ครีเอเตอร์ ข", "ได้รับสินค้าแล้ว กำลังถ่าย", "plain"],
  ["ครีเอเตอร์ ค", "รอตอบรับคำชวน", "plain"],
  ["ครีเอเตอร์ ง", "โพสต์แล้ว งานจบ", "good"],
];

/** what a brand sees while several creators work on one brief */
export function CampaignSample({ className }: { className?: string }) {
  return (
    <Card as="div" className={className}>
      <p className="flex items-center justify-between gap-3 text-xl font-semibold">
        แคมเปญสบู่สมุนไพร <SampleTag />
      </p>
      <p className="mt-3 rounded-2xl bg-sky-tint px-4 py-3 text-sm text-sky-ink">สบู่สมุนไพร ผิวแพ้ง่าย รีวิวใช้จริง 7 วัน ห้ามพูดว่ารักษาสิว</p>
      <ul className="-mb-2 mt-1.5 divide-y divide-line-2">
        {ROWS.map(([name, state, tone]) => (
          <li key={name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
            <span className="font-medium">{name}</span>
            <Tag tone={tone}>{state}</Tag>
          </li>
        ))}
      </ul>
    </Card>
  );
}

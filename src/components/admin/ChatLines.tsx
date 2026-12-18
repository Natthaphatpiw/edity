import type { OrderMessage } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Tag } from "@/components/ui/Card";
import { dateTime } from "./ui";

export const BY = { buyer: "ผู้จ้าง", creator: "ครีเอเตอร์", system: "ระบบ" } as const;

/** the messages of an order for an admin: both sides, what was taken down marked, `reported` pointed out */
export function ChatLines({ messages, reported, className }: { messages: OrderMessage[]; reported?: string; className?: string }) {
  return (
    <ul className={cn("grid gap-2.5 text-sm", className)}>
      {messages.map((m) => (
        <li key={m.id} className={cn("w-fit max-w-[90%] rounded-2xl px-4 py-2.5", m.from === "creator" ? "bg-note-sky" : "bg-n-100", m.id === reported && "ring-2 ring-bad")}>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
            <span className="tnum">
              {BY[m.from]}, {dateTime(m.at)}
            </span>
            {m.id === reported && <b className="font-medium text-bad">ข้อความที่ถูกรายงาน</b>}
            {m.removedAt && <Tag tone="bad">นำออกแล้ว</Tag>}
          </span>
          <span className="block whitespace-pre-line break-words">{m.from === "system" ? m.text.replaceAll(" · ", ", ") : m.text}</span>
        </li>
      ))}
    </ul>
  );
}

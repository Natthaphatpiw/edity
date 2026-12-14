import { SampleTag } from "@/components/ui/Marks";
import { Note } from "@/components/ui/Note";
import { cn } from "@/lib/util/format";

/** an example of a draft with a client's comments on it, marked as one; times fit the 8-second sample clip */
const PINS: [time: string, left: string, text: string][] = [
  ["0:01", "14%", "ขึ้นชื่อแบรนด์ให้ชัดกว่านี้"],
  ["0:04", "49%", "ราคาโปรเหลือ 199 แล้วนะคะ"],
  ["0:06", "77%", "ตรงนี้ชอบมาก ไม่ต้องแก้"],
];

/** what Creator Hub does, seen rather than described: a clip, and a client's notes pinned to its seconds */
export function DraftSample({ className }: { className?: string }) {
  return (
    <div className={cn("grid w-full max-w-[460px] grid-cols-2 items-center gap-5", className)}>
      <div>
        <div className="aspect-[9/16] overflow-hidden rounded-2xl bg-n-900 ring-1 ring-ink/10">
          <video src="/brand/tpl/perfume-notes.mp4" poster="/brand/tpl/perfume-notes.jpg" autoPlay muted loop playsInline aria-label="คลิปตัวอย่างที่ส่งให้ลูกค้าตรวจ" className="h-full w-full object-cover" />
        </div>
        <div aria-hidden className="relative mt-3 h-4">
          <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-n-200" />
          {PINS.map(([time, left]) => (
            <span key={time} style={{ left }} className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-deep ring-2 ring-white" />
          ))}
        </div>
      </div>
      <div>
        <ul className="grid grid-cols-1 gap-4">
          {PINS.map(([time, , text], i) => (
            <Note key={time} as="li" tone={i === 2 ? "lime" : "sky"} tilt={i % 2 ? 1.2 : -1.2} className="text-base">
              <span className="tnum mr-1.5 font-semibold">{time}</span>
              {text}
            </Note>
          ))}
        </ul>
        <p className="mt-4">
          <SampleTag />
        </p>
      </div>
    </div>
  );
}

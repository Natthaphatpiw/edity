import type { Metadata } from "next";
import { CreatorPrices } from "@/components/hub/CreatorPrices";
import { DraftSample } from "@/components/hub/DraftSample";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "สำหรับครีเอเตอร์",
  description: "ถ่ายคลิปอย่างเดียว Edity ช่วยตัดตามสไตล์คุณ ส่งให้แบรนด์ตรวจ และตามเก็บเงินให้ครบ",
};

const STEPS: [title: string, text: string][] = [
  ["ถ่าย", "ให้ Edity เขียนบทกับช่วงเปิด 3 แบบ เตือนคำที่เสี่ยงโดนปิดตะกร้า แล้วอ่านจากจอตอนถ่าย"],
  ["ให้ AI ตัด", "ส่งฟุตเทจดิบกับคลิปที่ชอบ ได้คลิปพร้อมซับ เสียง และจังหวะแบบเดียวกัน"],
  ["ส่งให้ตรวจ", "ลูกค้าปักคอมเมนต์ตามวินาที แล้วกดให้ Edity ช่วยแก้ตามคอมเมนต์"],
  ["เก็บเงิน", "ออกใบเสนอราคาและใบแจ้งหนี้ รู้ว่าใครค้างจ่ายเกิน 15 วัน พร้อมข้อความทวง"],
  ["ได้งานต่อ", "มีเดียคิทโชว์คลิปกับเรต คลิปเดิมแตกเป็น 3 แบบเปิดไว้ขายแบรนด์ยิงแอด"],
];

export default function ForCreatorsPage() {
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-6 md:pt-14">
      <section className="grid items-center gap-x-14 gap-y-12 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <h1 className="text-balance text-[2.1rem] font-bold leading-[1.2] tracking-[-0.01em] md:text-[2.7rem]">
            <span className="whitespace-nowrap">ถ่ายอย่างเดียว</span> <span className="whitespace-nowrap">ที่เหลือโยนให้ Edity</span>
          </h1>
          <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-ink-2">ตัดคลิปตามสไตล์คุณ ส่งลิงก์ให้แบรนด์ตรวจ แล้วตามเก็บเงินให้ครบ ในบัญชีเดียว</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink href="/studio" size="lg">
              ตัดคลิปแรก
            </ButtonLink>
            <ButtonLink href="/hub" variant="line" size="lg">
              เปิด Creator Hub
            </ButtonLink>
          </div>
        </div>

        <DraftSample className="mx-auto" />
      </section>

      <section className="mt-16 border-t border-line-2 pt-12" aria-labelledby="how-h">
        <h2 id="how-h" className="text-[1.6rem] font-bold leading-tight md:text-[1.9rem]">
          หนึ่งคลิป ตั้งแต่ถ่ายจนได้เงิน
        </h2>
        <ol className="mt-6 grid gap-x-7 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-3 lg:block">
              <span className="tnum grid size-7 shrink-0 place-items-center rounded-full border border-ink text-[14px] font-semibold">{i + 1}</span>
              <div className="lg:mt-3">
                <h3 className="text-[1.1rem] font-semibold leading-snug">{title}</h3>
                <p className="mt-1 text-[15px] text-ink-2">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14 border-t border-line-2 pt-12" aria-labelledby="price-h">
        <h2 id="price-h" className="text-[1.6rem] font-bold leading-tight md:text-[1.9rem]">
          ราคา
        </h2>
        <p className="mb-6 mt-2 text-[16px] text-ink-2">เริ่มได้โดยไม่ต้องสมัครแพ็กเกจ</p>
        <CreatorPrices />
      </section>
    </div>
  );
}

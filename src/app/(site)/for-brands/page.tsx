import type { Metadata } from "next";
import { BrandPrices } from "@/components/employer/BrandPrices";
import { CampaignSample } from "@/components/employer/CampaignSample";
import { ButtonLink } from "@/components/ui/Button";
import { FEES } from "@/lib/api/types";

export const metadata: Metadata = {
  title: "จ้างครีเอเตอร์รีวิวสินค้า",
  description: "เล่าว่าขายอะไร ให้ AI ช่วยหาครีเอเตอร์ ตรวจร่างก่อนโพสต์ และจ่ายผ่าน Safe Pay บน Edity",
};

const STEPS: [title: string, text: string][] = [
  ["เล่างาน", "บอกสินค้า จุดขาย และคำที่ห้ามใช้ ให้ AI ช่วยร่างบรีฟได้"],
  ["เลือกคน", "ให้ AI ช่วยหา ค้นเอง หรือลงประกาศรอข้อเสนอ"],
  ["ตรวจร่าง", "ปักความเห็นลงวินาทีที่อยากแก้ ก่อนคลิปจะขึ้นจริง"],
  ["งานจบ เงินจึงออก", `เงินพักไว้ใน Safe Pay ครีเอเตอร์ได้รับเมื่อคุณยืนยัน ถ้าไม่ตอบภายใน ${FEES.autoApproveHours} ชม. ระบบยืนยันให้`],
];

export default function ForBrandsPage() {
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-6 md:pt-14">
      <section className="grid items-center gap-x-14 gap-y-10 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <h1 className="text-balance text-[2.1rem] font-bold leading-[1.2] tracking-[-0.01em] md:text-[2.7rem]">
            <span className="whitespace-nowrap">จ้างครีเอเตอร์</span> <span className="whitespace-nowrap">รีวิวสินค้าของคุณ</span>
          </h1>
          <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-ink-2">เล่าว่าขายอะไร Edity ช่วยหาคนที่เหมาะ คุณตรวจร่างก่อนทุกครั้ง แล้วจ่ายเมื่องานเสร็จ</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink href="/employer/find" size="lg">
              หาครีเอเตอร์
            </ButtonLink>
            <ButtonLink href="/employer/jobs/new" variant="line" size="lg">
              ลงประกาศงานฟรี
            </ButtonLink>
          </div>
        </div>

        <CampaignSample />
      </section>

      <section className="mt-16 border-t border-line-2 pt-12" aria-labelledby="how-h">
        <h2 id="how-h" className="text-[1.6rem] font-bold leading-tight md:text-[1.9rem]">
          ทำงานกันอย่างไร
        </h2>
        <ol className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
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
        <BrandPrices />
      </section>
    </div>
  );
}

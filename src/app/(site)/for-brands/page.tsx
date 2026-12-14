import type { Metadata } from "next";
import { BrandPrices } from "@/components/employer/BrandPrices";
import { CampaignSample } from "@/components/employer/CampaignSample";
import { ButtonLink } from "@/components/ui/Button";
import { Walk } from "@/components/ui/Walk";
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
    <div className="mx-auto max-w-[1100px] px-4 pb-4 pt-8 sm:px-6 md:pt-14 short:pt-6">
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div>
          <h1 className="text-3xl font-bold md:text-4xl short:text-3xl">
            <span className="whitespace-nowrap">จ้างครีเอเตอร์</span> <span className="whitespace-nowrap">รีวิวสินค้าของคุณ</span>
          </h1>
          <p className="mt-4 max-w-[46ch] text-lg text-ink-2">เล่าว่าขายอะไร Edity ช่วยหาคนที่เหมาะ คุณตรวจร่างก่อนทุกครั้ง แล้วจ่ายเมื่องานเสร็จ</p>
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

      <Walk id="how-h" title="ทำงานกันอย่างไร" steps={STEPS} />

      <section className="pt-20 md:pt-24" aria-labelledby="price-h">
        <h2 id="price-h" className="text-2xl font-bold">
          ราคา
        </h2>
        <p className="mb-6 mt-1 text-ink-2">เริ่มได้โดยไม่ต้องสมัครแพ็กเกจ</p>
        <BrandPrices />
      </section>
    </div>
  );
}

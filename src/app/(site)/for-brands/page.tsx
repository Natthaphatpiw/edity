import type { Metadata } from "next";
import { BrandPrices } from "@/components/employer/BrandPrices";
import { CampaignSample } from "@/components/employer/CampaignSample";
import { ButtonLink } from "@/components/ui/Button";
import { Page } from "@/components/ui/PageHead";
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
    <Page>
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-9 pb-9 md:py-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pb-11">
        <div>
          <h1 className="text-3xl font-semibold md:text-4xl short:text-3xl">
            <span className="inline-block">จ้างครีเอเตอร์</span> <span className="inline-block">รีวิวสินค้าของคุณ</span>
          </h1>
          <p className="mt-3 max-w-[46ch] text-lg text-n-700">เล่าว่าขายอะไร Edity ช่วยหาคนที่เหมาะ คุณตรวจร่างก่อนทุกครั้ง แล้วจ่ายเมื่องานเสร็จ</p>
          <div className="mt-6 flex flex-wrap gap-2.5 max-sm:[&>*]:w-full">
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

      <section className="pt-10" aria-labelledby="price-h">
        <h2 id="price-h" className="text-2xl font-semibold">
          ราคา
        </h2>
        <p className="mb-4 mt-0.5 text-ink-2">เริ่มได้โดยไม่ต้องสมัครแพ็กเกจ</p>
        <BrandPrices />
      </section>
    </Page>
  );
}

import type { Metadata } from "next";
import { CreatorPrices } from "@/components/hub/CreatorPrices";
import { DraftSample } from "@/components/hub/DraftSample";
import { ButtonLink } from "@/components/ui/Button";
import { Page } from "@/components/ui/PageHead";
import { Walk } from "@/components/ui/Walk";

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
    <Page>
      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-9 pb-9 md:py-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pb-11">
        <div>
          <h1 className="text-3xl font-semibold md:text-4xl short:text-3xl">
            <span className="inline-block">ถ่ายอย่างเดียว</span> <span className="inline-block">ที่เหลือโยนให้ Edity</span>
          </h1>
          <p className="mt-3 max-w-[46ch] text-lg text-n-700">ตัดคลิปตามสไตล์คุณ ส่งลิงก์ให้แบรนด์ตรวจ แล้วตามเก็บเงินให้ครบ ในบัญชีเดียว</p>
          <div className="mt-6 flex flex-wrap gap-2.5 max-sm:[&>*]:w-full">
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

      <Walk id="how-h" title="หนึ่งคลิป ตั้งแต่ถ่ายจนได้เงิน" steps={STEPS} />

      <section className="pt-10" aria-labelledby="price-h">
        <h2 id="price-h" className="text-2xl font-semibold">
          ราคา
        </h2>
        <p className="mb-4 mt-0.5 text-ink-2">เริ่มได้โดยไม่ต้องสมัครแพ็กเกจ</p>
        <CreatorPrices />
      </section>
    </Page>
  );
}

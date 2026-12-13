import { FEES } from "@/lib/api/types";
import { Intro } from "@/components/workspace/Intro";
import { CampaignSample } from "./CampaignSample";

export function EmployerIntro() {
  return (
    <Intro
      title={
        <>
          <span className="whitespace-nowrap">หาครีเอเตอร์ที่เหมาะ</span> <span className="whitespace-nowrap">กับสินค้าของคุณ</span>
        </>
      }
      lead="บอกว่าขายอะไรและอยากได้คลิปแบบไหน แล้วเลือกคนทำ ตรวจร่าง และจ่ายเงินได้ในที่เดียว"
      rows={[
        ["ให้ AI ช่วยหา", "พิมพ์บรีฟ ได้ครีเอเตอร์ไม่เกิน 5 คน พร้อมเหตุผลและจุดที่ควรเช็ก"],
        ["ลงประกาศงาน", "ครีเอเตอร์ยื่นข้อเสนอพร้อมราคามาให้เลือก ลงประกาศฟรี"],
        ["จ้างหลายคน", "บรีฟเดียวใช้ได้ทั้งแคมเปญ ตามเลขพัสดุ ร่าง และโพสต์ของทุกคนในตารางเดียว"],
        ["จ่ายผ่าน Safe Pay", `เงินพักไว้กับ Edity จนงานจบ ค่าบริการ ${FEES.buyerPct}% ของค่าจ้าง`],
      ]}
      more={{ href: "/for-brands", label: "ดูราคาและวิธีทำงาน" }}
      aside={<CampaignSample />}
    />
  );
}

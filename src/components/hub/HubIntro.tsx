import { Intro } from "@/components/workspace/Intro";
import { DraftSample } from "./DraftSample";

/** what is inside Creator Hub, in the words used wherever it is introduced */
export const HUB_ROWS: [name: string, what: string][] = [
  ["ส่งคลิปให้ตรวจ", "ลูกค้าเปิดลิงก์แล้วปักคอมเมนต์ตามวินาที คลิปมีลายน้ำจนกว่างานจะผ่าน"],
  ["มีเดียคิท", "หน้าเดียวรวมคลิป เรต และปุ่มขอใบเสนอราคา แปะลิงก์ไว้หน้าโปรไฟล์ได้"],
  ["แพลนเนอร์", "บทพูดก่อนถ่าย วันโพสต์ และดีลกับแบรนด์ ตั้งแต่ทักมาจนได้เงิน"],
  ["การเงินและภาษี", "รู้ว่าใครยังไม่จ่าย ออกใบเสนอราคา ใบแจ้งหนี้ และเก็บใบ 50 ทวิ"],
];

export function HubIntro() {
  return (
    <Intro
      title={
        <>
          <span className="whitespace-nowrap">Creator Hub</span> <span className="whitespace-nowrap">ที่ทำงานของครีเอเตอร์</span>
        </>
      }
      lead="ตัดคลิปเสร็จแล้ว ส่งให้แบรนด์ตรวจ เก็บเงิน และหางานถัดไปได้จากที่นี่ เริ่มใช้ฟรี"
      rows={HUB_ROWS}
      more={{ href: "/for-creators", label: "ดูวิธีใช้และราคา" }}
      aside={<DraftSample className="lg:ml-auto" />}
    />
  );
}

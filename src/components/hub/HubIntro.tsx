import { Note } from "@/components/ui/Note";
import { Intro } from "@/components/workspace/Intro";

/** what is inside Creator Hub, in the words used wherever it is introduced */
export const HUB_ROWS: [name: string, what: string][] = [
  ["โปรไฟล์ครีเอเตอร์", "สิ่งที่นายจ้างใช้ตัดสินใจ: หมวดที่ทำ ช่องทาง ยอดผู้ติดตาม สไตล์คลิป และราคาเริ่มต้น"],
  ["บริการที่ขาย", "ตั้งแพ็กเกจ ราคา และวันส่งงาน นายจ้างสั่งได้เลยและจ่ายผ่าน Safe Pay"],
  ["ผลงานและคลังวิดีโอ", "แปะลิงก์ผลงานได้ฟรี ถ้าใช้ Pro เก็บไฟล์คลิปไว้กับ Edity แล้วโชว์ในโปรไฟล์ได้"],
  ["แพลนเนอร์", "ปฏิทินคอนเทนต์ งานจ้าง และรายรับ รวมงานที่รับนอก Edity ไว้ด้วยกัน"],
];

export function HubIntro() {
  return (
    <Intro
      title={
        <>
          <span className="whitespace-nowrap">Creator Hub</span> <span className="whitespace-nowrap">ที่ทำงานของครีเอเตอร์</span>
        </>
      }
      lead="ทำโปรไฟล์ให้นายจ้างเจอ ลงบริการที่รับทำ เก็บผลงาน แล้ววางแผนงานกับรายรับในที่เดียว ใช้ได้ฟรี มีเฉพาะคลังวิดีโอที่เป็นของแพ็กเกจ Pro"
      rows={HUB_ROWS}
      aside={
        <div className="grid max-w-[340px] gap-5">
          <Note tone="sky" tilt={-1.5}>
            กรอกโปรไฟล์ครั้งเดียว ใช้ยื่นข้อเสนองานจากแบรนด์ได้ทุกงาน
          </Note>
          <Note tone="lime" tilt={1.2} className="ml-8">
            งานที่รับเองนอกระบบก็จดไว้ในแพลนเนอร์ได้ สิ้นเดือนเห็นรายรับรวม
          </Note>
        </div>
      }
    />
  );
}

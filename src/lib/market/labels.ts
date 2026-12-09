import type { MarkKind } from "@/components/ui/Marks";
import type { OrderAction, OrderStatus } from "@/lib/api/types";

export const ORDER_STATUS: Record<OrderStatus, { label: string; mark: MarkKind; hint: string }> = {
  awaiting_payment: { label: "รอชำระเงิน", mark: "wait", hint: "ชำระเข้า Safe Pay แล้วครีเอเตอร์จึงเริ่มงาน" },
  in_progress: { label: "กำลังทำงาน", mark: "now", hint: "ครีเอเตอร์กำลังถ่ายและตัด" },
  draft_submitted: { label: "ส่งร่างแล้ว รอตรวจ", mark: "now", hint: "แบรนด์ตรวจร่าง อนุมัติหรือขอแก้" },
  revision_requested: { label: "ขอแก้ร่าง", mark: "now", hint: "ครีเอเตอร์แก้ตามที่ขอแล้วส่งใหม่" },
  draft_approved: { label: "อนุมัติร่างแล้ว รอโพสต์", mark: "now", hint: "ครีเอเตอร์ลงโพสต์จริงแล้วแนบลิงก์" },
  posted: { label: "โพสต์แล้ว รอยืนยัน", mark: "now", hint: "แบรนด์ยืนยันโพสต์ แล้ว Safe Pay ปล่อยเงิน" },
  completed: { label: "เสร็จสิ้น", mark: "tick", hint: "ปล่อยเงินให้ครีเอเตอร์แล้ว" },
  cancelled: { label: "ยกเลิก", mark: "strike", hint: "" },
  disputed: { label: "แจ้งปัญหา", mark: "strike", hint: "ทีม Edity กำลังตรวจสอบ" },
  refunded: { label: "คืนเงินแล้ว", mark: "strike", hint: "" },
};

/** the happy path, drawn as a timeline on the order page */
export const ORDER_PATH: OrderStatus[] = ["awaiting_payment", "in_progress", "draft_submitted", "draft_approved", "posted", "completed"];

export const ACTION_LABEL: Record<OrderAction, string> = {
  pay: "ชำระเงินเข้า Safe Pay",
  submit_draft: "ส่งร่างให้ตรวจ",
  request_revision: "ขอแก้ร่าง",
  approve_draft: "อนุมัติร่าง",
  submit_post: "แนบลิงก์โพสต์",
  confirm_post: "ยืนยันโพสต์และปล่อยเงิน",
  cancel: "ยกเลิกออเดอร์",
  dispute: "แจ้งปัญหา",
};

export const LEVEL_LABEL = { new: "ครีเอเตอร์ใหม่", rising: "กำลังมาแรง", pro: "มือโปร" } as const;

export const CAPTION_MODE: Record<string, string> = {
  "selective-focus": "ขึ้นเฉพาะคำสำคัญ",
  "full-punchy": "ซับทุกประโยค จังหวะเร็ว",
  "full-clean": "ซับเต็ม เรียบ",
  none: "ไม่มีซับ",
};
export const MUSIC_MODE: Record<string, string> = { none: "ไม่ใส่เพลง", "subtle-bed": "เพลงเบา ๆ หลังเสียงพูด", upbeat: "เพลงจังหวะสนุก" };
export const PACING: Record<string, string> = { "jump-tight": "ตัดถี่ ไม่เว้นช่วง", natural: "จังหวะธรรมชาติ", montage: "ตัดแบบมอนทาจ" };

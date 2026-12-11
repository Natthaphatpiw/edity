/**
 * What น้อง Edity says in the editor. Short, and tied to what is on screen where it can be.
 * A tip is shown once per visit at most.
 */

export interface EditorSnapshot {
  clips: number;
  /** a clip arrived on an empty timeline during this visit */
  justGotFirstClip: boolean;
  /** exactly one text clip is selected */
  textSelected: boolean;
  /** the export dialog has been opened during this visit */
  exportSeen: boolean;
  /** seconds spent in the editor this visit */
  seconds: number;
}

interface Tip {
  id: string;
  text: string;
  /** it is about what is on screen right now: said first when this holds, never when it does not */
  when?: (s: EditorSnapshot) => boolean;
  /** a general tip that only makes sense once this holds */
  needs?: (s: EditorSnapshot) => boolean;
}

/** how long after the editor opens before the first tip, and between tips afterwards */
export const FIRST_TIP_AFTER_MS = 12_000;
export const TIP_GAP_MS = 180_000;
/** the creator must have left the mouse and keyboard alone for this long */
export const CALM_MS = 4_000;
/** a tip that is not closed takes itself away after this long */
export const TIP_STAYS_MS = 14_000;

const TIPS: Tip[] = [
  { id: "empty", text: "ไทม์ไลน์ยังว่างอยู่ ลากไฟล์จากคลังลงมาได้เลย หรือกดที่น้อง Edity แล้วบอกให้ตัดให้", when: (s) => s.clips === 0 },
  { id: "first-clip", text: "มีคลิปบนไทม์ไลน์แล้ว ลองกดเล่นดูหนึ่งรอบก่อน จะเห็นว่าช่วงไหนควรตัดออก", when: (s) => s.justGotFirstClip },
  { id: "text", text: "เลือกข้อความอยู่ กดที่น้อง Edity แล้วพิมพ์บอกได้ เช่น ให้ใหญ่ขึ้น หรือย้ายมากลางจอ", when: (s) => s.textSelected },
  { id: "export", text: "ตัดเสร็จเมื่อไหร่ กดส่งออกที่มุมขวาบน จะได้ไฟล์วิดีโอไว้โพสต์", when: (s) => s.clips > 0 && !s.exportSeen && s.seconds > 240 },
  { id: "ask", text: "กดที่น้อง Edity เพื่อพิมพ์สั่งงาน เช่น ตัดช่วงเงียบออกแล้วใส่ซับให้ครบ" },
  { id: "undo", text: "สิ่งที่ให้ AI แก้ กดย้อนกลับได้เสมอ อยากลองแบบไหนสั่งดูก่อนได้" },
  { id: "move", text: "ถ้าน้อง Edity บังงานอยู่ ลากไปวางตรงอื่นได้ หรือกดกากบาทเพื่อเก็บไว้ก่อน" },
  { id: "select", text: "เลือกชิ้นบนไทม์ไลน์ก่อนพิมพ์สั่ง น้อง Edity จะรู้ว่าหมายถึงชิ้นไหน", needs: (s) => s.clips > 1 },
];

/** the next tip worth saying now: one that fits what is on screen first, then a general one */
export function nextTip(s: EditorSnapshot, said: ReadonlySet<string>): Tip | null {
  const open = TIPS.filter((t) => !said.has(t.id));
  return open.find((t) => t.when?.(s)) ?? open.find((t) => !t.when && (t.needs?.(s) ?? true)) ?? null;
}

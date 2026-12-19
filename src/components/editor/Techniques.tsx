"use client";

/**
 * Editing techniques as one press. The playhead says where; the buttons write the keyframes and the
 * graph, and play the move once so the result is seen at once.
 */
import { useState } from "react";
import { useEditor } from "@/lib/editor/store";
import type { Clip } from "@/lib/editor/types";
import { TECHNIQUE_LABELS, type TechniqueId } from "@/lib/editor/techniques";
import { addEffect, runTechnique } from "./actions";
import { Chip, Section, Toggle, cx } from "./ui";
import { press } from "@/components/ui/Button";

const STRENGTH = ["เบา", "กลาง", "แรง"] as const;
const SPEED: { label: string; dur: number }[] = [
  { label: "ไว", dur: 0.25 },
  { label: "กลาง", dur: 0.35 },
  { label: "นุ่ม", dur: 0.5 },
];
const SPOTS = [0.2, 0.5, 0.8];
const SPOT_NAME = [
  ["ซ้ายบน", "กลางบน", "ขวาบน"],
  ["ซ้าย", "กลาง", "ขวา"],
  ["ซ้ายล่าง", "กลางล่าง", "ขวาล่าง"],
];

const HINT: Record<TechniqueId, string> = {
  "punch-in": "ซูมพุ่งเข้าแล้วค้าง เน้นคำหรือจังหวะสำคัญ",
  "punch-out": "ถอยกลับขนาดเดิม ใช้ปิดช่วงที่ซูมไว้",
  "slow-zoom": "ค่อย ๆ ซูมตลอดคลิป ภาพไม่นิ่งตาย",
  reframe: "ซูมแล้วเลื่อนให้จุดที่เลือกมาอยู่กลางจอ",
  "pop-in": "ขยายจากเล็กแล้วเด้งนิดหนึ่งตอนขึ้นจอ",
};

export function Techniques({ clip, isMain }: { clip: Clip; isMain: boolean }) {
  const [strength, setStrength] = useState<0 | 1 | 2>(1);
  const [speed, setSpeed] = useState(1);
  const [spot, setSpot] = useState<[number, number]>([1, 1]);
  const [sound, setSound] = useState(false);
  const [said, setSaid] = useState("");
  const picture = clip.type === "video" || clip.type === "image";
  const list: TechniqueId[] = picture ? (isMain ? ["punch-in", "punch-out", "slow-zoom", "reframe"] : ["punch-in", "punch-out", "slow-zoom", "pop-in"]) : ["pop-in", "punch-in", "punch-out"];
  const run = (id: TechniqueId) =>
    setSaid(runTechnique(clip.id, id, { strength, dur: id === "reframe" ? SPEED[speed].dur + 0.2 : SPEED[speed].dur, focus: { x: SPOTS[spot[0]], y: SPOTS[spot[1]] } }, sound));
  return (
    <Section title="เทคนิคสำเร็จรูป">
      <p className="text-xs leading-relaxed text-ed-muted">วางหัวอ่านตรงจังหวะที่อยากเน้น แล้วกดเทคนิค ระบบวางคีย์เฟรมและกราฟให้ แก้ต่อได้ในแท็บพื้นฐาน</p>
      <div className="grid grid-cols-2 gap-2">
        {list.map((id) => (
          <button key={id} type="button" onClick={() => run(id)} className={cx("flex min-h-16 flex-col items-start justify-center gap-0.5 rounded-2xl bg-n-100 px-3 py-2 text-left hover:bg-n-200", press)}>
            <span className="text-xs font-medium text-ed-text">{TECHNIQUE_LABELS[id]}</span>
            <span className="text-xs leading-snug text-ed-muted">{HINT[id]}</span>
          </button>
        ))}
        {picture && isMain && (
          <button
            type="button"
            onClick={() => {
              addEffect("shake");
              setSaid("วางเอฟเฟกต์ “สั่น” ที่หัวอ่านแล้ว ปรับความยาวได้ในไทม์ไลน์");
            }}
            className={cx("flex min-h-16 flex-col items-start justify-center gap-0.5 rounded-2xl bg-n-100 px-3 py-2 text-left hover:bg-n-200", press)}
          >
            <span className="text-xs font-medium text-ed-text">สั่นกระแทก</span>
            <span className="text-xs leading-snug text-ed-muted">ทั้งจอสั่นสั้น ๆ ตรงจังหวะมุกหรือเสียงกระแทก</span>
          </button>
        )}
      </div>
      <div className="flex min-h-8 items-center gap-3 text-xs">
        <span className="w-20 shrink-0 text-ed-muted">ความแรง</span>
        <div className="flex flex-wrap gap-1.5">
          {STRENGTH.map((l, i) => (
            <Chip key={l} active={strength === i} onClick={() => setStrength(i as 0 | 1 | 2)}>
              {l}
            </Chip>
          ))}
        </div>
      </div>
      <div className="flex min-h-8 items-center gap-3 text-xs">
        <span className="w-20 shrink-0 text-ed-muted">จังหวะ</span>
        <div className="flex flex-wrap gap-1.5">
          {SPEED.map((sp, i) => (
            <Chip key={sp.label} active={speed === i} onClick={() => setSpeed(i)}>
              {sp.label}
            </Chip>
          ))}
        </div>
      </div>
      {picture && (
        <div className="flex items-center gap-3 text-xs">
          <span className="w-20 shrink-0 text-ed-muted">จุดที่ซูมไป</span>
          <div role="radiogroup" aria-label="จุดที่ซูมไป" className="grid w-24 grid-cols-3 gap-1 rounded-xl bg-n-100 p-1 pointer-coarse:w-36">
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((col) => {
                const on = spot[0] === col && spot[1] === r;
                return (
                  <button
                    key={`${r}${col}`}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={SPOT_NAME[r][col]}
                    title={SPOT_NAME[r][col]}
                    onClick={() => setSpot([col, r])}
                    className={cx("grid aspect-square place-items-center rounded-lg", on ? "bg-ed-text" : "bg-white hover:bg-n-200")}
                  >
                    <span className={cx("size-1.5 rounded-full", on ? "bg-white" : "bg-n-400")} />
                  </button>
                );
              }),
            )}
          </div>
        </div>
      )}
      <label className="flex min-h-8 items-center justify-between gap-3 text-xs text-ed-text">
        <span>ใส่เสียงประกอบให้ด้วย</span>
        <Toggle checked={sound} onChange={setSound} label="ใส่เสียงประกอบคู่กับเทคนิค" />
      </label>
      {said && (
        <p role="status" className="text-xs leading-relaxed text-ed-muted">
          {said}
        </p>
      )}
    </Section>
  );
}

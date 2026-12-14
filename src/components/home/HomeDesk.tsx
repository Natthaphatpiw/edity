"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { openEditorWith, useIntake, type DeskMode } from "@/lib/studio/intake";
import { StyleDesk } from "@/components/studio/StyleDesk";

/** the first viewport's heading follows the way of working picked on the desk */
const HERO: Record<DeskMode, { lines: [string, string]; lead: string }> = {
  reference: {
    lines: ["ส่งคลิปตัวอย่างมาให้ Edity", "ตัดคลิปให้แบบเดียวกัน"],
    lead: "Edity จะดูว่าคุณต้องการสไตล์แบบไหน แล้วตัดฟุตเทจใหม่ตามนั้น ได้คลิปที่เปิดแก้ต่อได้ทุกชิ้น",
  },
  brief: {
    lines: ["ตัดต่อวิดีโอของคุณ", "ใน 1 คลิก"],
    lead: "ใส่คลิป บอกแนวที่อยากได้ แล้วกดครั้งเดียว Edity ตัดช่วงเงียบ ใส่ซับ ข้อความ และภาพประกอบให้ ได้คลิปที่เปิดแก้ต่อได้ทุกชิ้น",
  },
};

export function HomeDesk() {
  const router = useRouter();
  const park = useIntake((s) => s.park);
  const [mode, setMode] = useState<DeskMode>("reference");
  const hero = HERO[mode];
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-x-12 gap-y-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <h1 className="text-3xl font-bold sm:text-4xl short:text-3xl">
          <span className="inline-block">{hero.lines[0]}</span> <span className="inline-block">{hero.lines[1]}</span>
        </h1>
        <p className="max-w-[54ch] pb-1.5 text-base text-ink-2 xl:text-lg">{hero.lead}</p>
      </div>
      <div className="mt-6">
        <StyleDesk
          onModeChange={setMode}
          onSubmit={(i) => {
            park(i);
            router.push("/studio");
          }}
          onManual={(i) => openEditorWith(i, router)}
        />
      </div>
    </>
  );
}

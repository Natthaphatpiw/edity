"use client";

/**
 * Clips the AI did not finish before the page was closed: how each one stands, and what can be done.
 * On the Studio's desk and in the clip library. Nothing is drawn when there is nothing waiting.
 */
import { useEffect, useState } from "react";
import { useSession } from "@/lib/api/session";
import { discard, useHeldRuns, type RunState, type RunView } from "@/lib/ai/held-runs";
import { thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead, Tag } from "@/components/ui/Card";

type Tone = "sky" | "good" | "bad" | "warn" | "plain";
/** one wording for every place that shows a held clip */
export const HELD_WORDS: Record<RunState, { tag: string; tone: Tone; line: string; action?: string }> = {
  going: { tag: "ค้างไว้กลางทาง", tone: "sky", line: "ทำต่อจากเดิมได้ ขั้นที่เสร็จแล้วไม่คิดเครดิตซ้ำ", action: "ทำต่อ" },
  ready: { tag: "AI ทำเสร็จแล้ว", tone: "good", line: "เหลือแค่ประกอบคลิป ไม่ใช้เครดิตเพิ่ม", action: "ดูผลงาน" },
  failed: { tag: "ทำไม่สำเร็จ", tone: "bad", line: "ลองอีกครั้งได้ ขั้นที่เสร็จแล้วไม่คิดเครดิตซ้ำ", action: "ลองอีกครั้ง" },
  credits: { tag: "เครดิตหมดกลางทาง", tone: "warn", line: "เติมเครดิตแล้วทำต่อจากเดิมได้ ขั้นที่เสร็จแล้วไม่คิดซ้ำ", action: "ทำต่อ" },
  expired: { tag: "หมดอายุแล้ว", tone: "plain", line: "ผลจาก AI เก็บไว้ 7 วัน เริ่มใหม่ได้ แต่ใช้เครดิตเหมือนคลิปใหม่", action: "เริ่มใหม่" },
  lost: { tag: "ไม่พบไฟล์คลิป", tone: "bad", line: "ไฟล์ของคลิปนี้ไม่อยู่ในเบราว์เซอร์นี้แล้ว จึงทำต่อไม่ได้" },
  offline: { tag: "ติดต่อเซิร์ฟเวอร์ไม่ได้", tone: "warn", line: "งานที่ค้างไว้ยังอยู่ ตรวจอินเทอร์เน็ตแล้วลองใหม่", action: "ลองอีกครั้ง" },
};

export function HeldRuns({ onGo, className }: { onGo: (v: RunView) => void; className?: string }) {
  const userId = useSession((s) => s.user?.id);
  const views = useHeldRuns((s) => s.views);
  const [asking, setAsking] = useState<string | null>(null);
  useEffect(() => {
    if (userId) void useHeldRuns.getState().refresh();
  }, [userId]);
  if (!userId || !views.length) return null;

  const go = (v: RunView) => {
    if (v.state === "offline") void useHeldRuns.getState().refresh();
    else onGo(v);
  };
  return (
    <Card className={className} aria-labelledby="held-runs">
      <CardHead id="held-runs" title="คลิปที่ทำค้างไว้" />
      <ul className="mt-2 divide-y divide-line-2">
        {views.map((v) => {
          const w = HELD_WORDS[v.state];
          return (
            <li key={v.run.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-3.5 last:pb-0">
              <div className="min-w-0 flex-1 basis-64">
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="min-w-0 truncate font-medium">{v.run.project.name || v.run.display}</span>
                  <Tag tone={w.tone}>{w.tag}</Tag>
                </p>
                {v.run.where === "editor" && <p className="mt-0.5 truncate text-sm">ที่ขอไว้: {v.run.display}</p>}
                {v.state === "failed" && v.run.stopped?.message && <p className="mt-1 break-words text-sm text-bad">{v.run.stopped.message}</p>}
                <p className="mt-0.5 text-sm text-ink-2">
                  {w.line} <span className="inline-block">เริ่มไว้ {thDate(new Date(v.run.startedAt).toISOString())}</span>
                </p>
              </div>
              {asking === v.run.id ? (
                <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1" role="group" aria-label="ยืนยันการลบ">
                  <Button size="sm" variant="line" onClick={() => setAsking(null)}>
                    เก็บไว้
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void discard(v)}>
                    ลบงานนี้
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                  <Button size="sm" variant="quiet" onClick={() => (v.state === "expired" || v.state === "lost" ? void discard(v) : setAsking(v.run.id))}>
                    ลบ
                  </Button>
                  {w.action && (
                    <Button size="sm" variant="line" onClick={() => go(v)}>
                      {w.action}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

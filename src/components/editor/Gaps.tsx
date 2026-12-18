"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { useProjects } from "@/lib/editor/projects";
import { bringFiles, fillGap } from "@/lib/editor/cloud";
import type { MediaAsset } from "@/lib/editor/types";
import { clock } from "@/lib/util/format";
import { useSubmit } from "@/lib/util/use-submit";
import { Modal, Problem, Progress } from "@/components/workspace/Modal";
import { Button } from "@/components/ui/Button";

const ACCEPT: Record<MediaAsset["kind"], string> = { video: "video/*,.mov,.mp4,.m4v,.webm", image: "image/*", audio: "audio/*" };
const isGap = (a: MediaAsset) => a.source === "upload" && !a.url;

/**
 * Files this project uses that are not on this device: on their way from the account, or to be picked
 * here by the person who has them. The cut itself is whole either way.
 */
export function Gaps() {
  const id = useEditor((s) => s.project.id);
  const gaps = useEditor((s) => s.project.assets.filter(isGap).length);
  const busy = useProjects((s) => s.busy[id]);
  const kept = useProjects((s) => s.cards?.find((c) => c.id === id)?.filesKept ?? 0);
  const [open, setOpen] = useState(false);
  if (!gaps && !open) return null;
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex justify-center">
      {gaps > 0 && (
      <div className="pop pointer-events-auto w-full max-w-md px-4 py-3 text-sm text-ed-text">
        {busy?.to === "device" ? (
          <Progress pct={busy.pct} label={`กำลังโหลดไฟล์จากบัญชี เหลือ ${gaps} ไฟล์`} />
        ) : (
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1">ไฟล์ของโปรเจกต์นี้ไม่อยู่ในเครื่อง {gaps} ไฟล์ ช่วงที่ใช้จะเห็นเป็นจอว่าง</p>
            <Button size="sm" variant="line" onClick={() => setOpen(true)}>
              ใส่ไฟล์
            </Button>
          </div>
        )}
      </div>
      )}
      {open && <FillDialog id={id} kept={kept} onClose={() => setOpen(false)} />}
    </div>
  );
}

function FillDialog({ id, kept, onClose }: { id: string; kept: number; onClose: () => void }) {
  // the ones that were missing when it opened: a filled one stays in the list with a tick
  const [asked] = useState(() => useEditor.getState().project.assets.filter(isGap));
  const assets = useEditor((s) => s.project.assets);
  const fetchAll = useSubmit();
  return (
    <Modal
      title="ใส่ไฟล์ที่ขาด"
      sub="เลือกไฟล์เดิมจากเครื่องนี้ จุดตัดและเอฟเฟกต์ยังอยู่ครบ"
      onClose={onClose}
      footer={
        <>
          {kept > 0 && (
            <Button variant="line" {...fetchAll.button} onClick={() => void fetchAll.run(() => bringFiles(id))}>
              โหลดจากบัญชี
            </Button>
          )}
          <Button onClick={onClose}>เสร็จแล้ว</Button>
        </>
      }
    >
      <Problem className="mb-3">{fetchAll.error}</Problem>
      <ul className="divide-y divide-line-2">
        {asked.map((a) => (
          <GapRow key={a.id} gap={a} filled={!isGap(assets.find((x) => x.id === a.id) ?? a)} />
        ))}
      </ul>
    </Modal>
  );
}

function GapRow({ gap, filled }: { gap: MediaAsset; filled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const pick = useSubmit();
  const what = gap.kind === "video" ? "วิดีโอ" : gap.kind === "audio" ? "เสียง" : "รูป";
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{gap.name}</p>
          <p className="tnum text-sm text-ink-2">{gap.kind === "image" ? (gap.width ? `${what} ${gap.width} x ${gap.height}` : what) : `${what} ยาว ${clock(gap.duration)}`}</p>
        </div>
        {filled ? (
          <span className="flex items-center gap-1.5 text-sm font-medium text-good">
            <Check size={16} aria-hidden /> ใส่แล้ว
          </span>
        ) : (
          <Button size="sm" variant="line" busy={pick.busy} onClick={() => input.current?.click()} aria-label={`เลือกไฟล์ ${gap.name}`}>
            เลือกไฟล์
          </Button>
        )}
        <input
          ref={input}
          type="file"
          hidden
          accept={ACCEPT[gap.kind]}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void pick.run(() => fillGap(gap, f));
          }}
        />
      </div>
      <Problem className="mt-2">{pick.error}</Problem>
    </li>
  );
}

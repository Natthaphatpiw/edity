"use client";

/**
 * Clean pop-up modal shown when uploading photos or secondary overlay videos (or clicking an
 * attached thumbnail to edit its note). Lets the user optionally specify where & how Edity
 * should place each asset — or skip with one click so AI chooses automatically.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { chipClass } from "@/components/ui/Pick";
import { areaClass } from "@/components/workspace/form";
import { Modal } from "@/components/workspace/Modal";

export interface PromptModalItem {
  id: string;
  file: File;
  kind: "picture" | "overlay";
  initialPrompt?: string;
}

const PHOTO_HINTS = [
  { label: "รูปสินค้าใหญ่แล้วย่อเกาะมุม", snippet: "ขึ้นใหญ่กลางจอแล้วย่อเกาะมุมค้างไว้ตอนพูดถึงสินค้านี้" },
  { label: "ป๊อปกลางจอ", snippet: "วางป๊อปกลางจอชั่วครู่" },
  { label: "กรอบมุมจอ (PiP)", snippet: "วางกรอบมุมจอไม่บังหน้า" },
  { label: "ขึ้นเต็มจอชั่วครู่", snippet: "ขึ้นเต็มจอชั่วครู่ให้เห็นชัด" },
];

const VIDEO_HINTS = [
  { label: "ซ้อนในเฟรมเดียวกัน (PiP)", snippet: "วางซ้อนเป็นกรอบเล็กในเฟรมเดียวกัน" },
  { label: "สลับขึ้นเต็มจอ (B-roll)", snippet: "สลับขึ้นเต็มจอระหว่างเสียงพูดหลักเดินต่อ" },
  { label: "แบ่งครึ่งจอบน-ล่าง", snippet: "แบ่งครึ่งจอบน-ล่าง" },
];

export function AssetPromptModal({
  items,
  editing,
  onSave,
  onSkip,
}: {
  items: PromptModalItem[];
  /** true when editing an already-attached item; false when freshly uploaded */
  editing?: boolean;
  onSave: (prompts: Record<string, string>) => void;
  onSkip: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((it) => [it.id, it.initialPrompt ?? ""])),
  );

  // previews: revoked a moment after unmount, and kept when React dev mode mounts the same list again
  const previews = useMemo(() => items.map((it) => ({ id: it.id, url: URL.createObjectURL(it.file) })), [items]);
  const pendingRevoke = useRef<{ list: typeof previews; timer: number } | null>(null);
  useEffect(() => {
    if (pendingRevoke.current?.list === previews) {
      window.clearTimeout(pendingRevoke.current.timer);
      pendingRevoke.current = null;
    }
    return () => {
      pendingRevoke.current = { list: previews, timer: window.setTimeout(() => previews.forEach((p) => URL.revokeObjectURL(p.url)), 0) };
    };
  }, [previews]);

  // the window opens on the first box (it can only take focus once the window is up)
  const form = useId();
  const firstBox = useRef<HTMLTextAreaElement>(null);
  useEffect(() => firstBox.current?.focus(), []);

  const kind = items[0]?.kind ?? "picture";
  const hints = kind === "overlay" ? VIDEO_HINTS : PHOTO_HINTS;

  const appendHint = (id: string, snippet: string) => {
    setValues((cur) => {
      const prev = (cur[id] ?? "").trim();
      if (prev.includes(snippet)) return cur;
      return { ...cur, [id]: prev ? `${prev} ${snippet}` : snippet };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: Record<string, string> = {};
    for (const it of items) {
      const v = (values[it.id] ?? "").trim();
      if (v) cleaned[it.id] = v.slice(0, 300);
    }
    onSave(cleaned);
  };

  const title =
    kind === "overlay"
      ? editing
        ? "คำสั่งการวางคลิปรอง"
        : items.length > 1
          ? `บอกตำแหน่งวางคลิปรอง ${items.length} คลิป`
          : "บอกตำแหน่งวางคลิปรองนี้"
      : editing
        ? "คำสั่งการวางรูปภาพ"
        : items.length > 1
          ? `บอกตำแหน่งวางรูปภาพ ${items.length} รูป`
          : "บอกตำแหน่งวางรูปนี้";

  return (
    <Modal
      title={title}
      sub="ระบุช่วงเวลาหรือวิธีวางที่อยากได้ ไม่ใส่ก็ได้ กดเสร็จสิ้นหรือข้ามเพื่อให้ AI เลือกช่วงที่เข้ากับคำพูดให้เอง"
      onClose={onSkip}
      footer={
        <>
          <Button variant="quiet" onClick={onSkip}>
            {editing ? "ยกเลิก" : "ข้าม ให้ AI เลือกช่วงเอง"}
          </Button>
          <Button type="submit" form={form}>
            {editing ? "บันทึกคำสั่ง" : "เสร็จสิ้น"}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={handleSubmit} className="divide-y divide-line-2">
        {items.map((it, idx) => {
          const url = previews[idx]?.url;
          return (
            <div key={it.id} className="py-4 first:pt-1 last:pb-1">
              <div className="flex items-center gap-3">
                <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-n-100">
                  {url ? (
                    it.kind === "overlay" ? (
                      <video src={`${url}#t=0.3`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    )
                  ) : (
                    <Duo name={it.kind === "overlay" ? "overlay" : "image"} size={24} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{it.file.name}</p>
                  <p className="text-sm text-ink-2">{it.kind === "overlay" ? "คลิปฟุตเทจรอง (B-roll / ซ้อนจอ)" : "รูปภาพประกอบคลิป"}</p>
                </div>
              </div>

              <label htmlFor={`asset-note-${it.id}`} className="mt-3 block text-sm font-medium">
                คำสั่งเพิ่มเติม <span className="text-xs font-normal text-muted">ไม่บังคับ</span>
              </label>
              <textarea
                ref={idx === 0 ? firstBox : undefined}
                id={`asset-note-${it.id}`}
                value={values[it.id] ?? ""}
                onChange={(e) => setValues((cur) => ({ ...cur, [it.id]: e.target.value }))}
                rows={2}
                maxLength={300}
                placeholder={
                  it.kind === "overlay"
                    ? "เช่น แปะเป็นจอเล็กมุมขวาตอนพูดถึงเนื้อครีม หรือ สลับเต็มจอตอนพูดถึงการอาบน้ำ"
                    : "เช่น เอารูปผู้ชายสะอาดนี้ใส่ตอนคลิปพูดถึงผู้ชายสะอาด"
                }
                className={`${areaClass} mt-1.5 block resize-none`}
              />

              <div className="mt-2 flex flex-wrap gap-1.5">
                {hints.map((h) => (
                  <button key={h.label} type="button" onClick={() => appendHint(it.id, h.snippet)} className={chipClass(false, "!min-h-9 !px-3 pointer-coarse:!min-h-11")}>
                    <Plus size={14} aria-hidden />
                    {h.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </form>
    </Modal>
  );
}

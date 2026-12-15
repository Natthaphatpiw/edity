"use client";

/**
 * Clean pop-up modal shown when uploading photos or secondary overlay videos (or clicking an
 * attached thumbnail to edit its note). Lets the user optionally specify where & how Edity
 * should place each asset — or skip with one click so AI chooses automatically.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Film, ImageIcon, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-prompt-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onSkip();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[88vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-object"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line-2 px-5 py-4">
          <div className="min-w-0">
            <h2 id="asset-prompt-title" className="text-lg font-bold leading-snug text-ink">
              {kind === "overlay"
                ? editing
                  ? "คำสั่งการวางคลิปรอง"
                  : items.length > 1
                    ? `บอกตำแหน่งวางคลิปรอง ${items.length} คลิป`
                    : "บอกตำแหน่งวางคลิปรองนี้"
                : editing
                  ? "คำสั่งการวางรูปภาพ"
                  : items.length > 1
                    ? `บอกตำแหน่งวางรูปภาพ ${items.length} รูป`
                    : "บอกตำแหน่งวางรูปนี้"}
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              ระบุช่วงเวลาหรือวิธีวางที่อยากได้ ไม่ใส่ก็ได้ กดเสร็จสิ้นหรือข้ามเพื่อให้ AI เลือกช่วงที่เข้ากับคำพูดให้เอง
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="ปิดหน้าต่าง"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-n-100 hover:text-ink pointer-coarse:h-11 pointer-coarse:w-11"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {items.map((it, idx) => {
            const url = previews[idx]?.url;
            return (
              <div key={it.id} className="rounded-xl border border-line-2 bg-n-50/70 p-3.5">
                <div className="flex items-start gap-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-n-900 ring-1 ring-ink/15">
                    {url ? (
                      it.kind === "overlay" ? (
                        <video src={`${url}#t=0.3`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt="" className="h-full w-full object-cover" />
                      )
                    ) : (
                      <div className="grid h-full place-items-center text-n-400">
                        {it.kind === "overlay" ? <Film size={20} /> : <ImageIcon size={20} />}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{it.file.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {it.kind === "overlay" ? "คลิปฟุตเทจรอง (B-roll / ซ้อนจอ)" : "รูปภาพประกอบคลิป"}
                    </p>
                  </div>
                </div>

                <label htmlFor={`asset-note-${it.id}`} className="mt-3 block text-xs font-medium text-ink-2">
                  คำสั่งเพิ่มเติม <span className="font-normal text-muted">(ไม่บังคับ)</span>
                </label>
                <textarea
                  id={`asset-note-${it.id}`}
                  value={values[it.id] ?? ""}
                  onChange={(e) => setValues((cur) => ({ ...cur, [it.id]: e.target.value }))}
                  autoFocus={idx === 0}
                  rows={2}
                  maxLength={300}
                  placeholder={
                    it.kind === "overlay"
                      ? "เช่น แปะเป็นจอเล็กมุมขวาตอนพูดถึงเนื้อครีม หรือ สลับเต็มจอตอนพูดถึงการอาบน้ำ"
                      : "เช่น เอารูปผู้ชายสะอาดนี้ใส่ตอนคลิปพูดถึงผู้ชายสะอาด"
                  }
                  className="mt-1.5 w-full resize-none rounded-xl border border-line bg-white px-3 py-2 text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-muted focus:border-ink"
                />

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {hints.map((h) => (
                    <button
                      key={h.label}
                      type="button"
                      onClick={() => appendHint(it.id, h.snippet)}
                      className="rounded-full border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink pointer-coarse:min-h-11"
                    >
                      + {h.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-line-2 bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onSkip}
            className="min-h-10 rounded-full px-4 py-2 text-sm font-medium text-ink-2 hover:bg-n-100 hover:text-ink pointer-coarse:min-h-11"
          >
            {editing ? "ยกเลิก" : "ข้าม ให้ AI เลือกช่วงเอง"}
          </button>
          <Button type="submit" size="md">
            {editing ? "บันทึกคำสั่ง" : "เสร็จสิ้น"}
          </Button>
        </div>
      </form>
    </div>
  );
}

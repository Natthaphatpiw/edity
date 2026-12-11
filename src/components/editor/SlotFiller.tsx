"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { importFile } from "@/lib/editor/media";
import { fillSlot, emptySlots } from "@/lib/templates/compile";
import { ensureSignals } from "./actions";
import type { Clip } from "@/lib/editor/types";

/** Shown on an empty template slot: what to film, and a button to drop the user's clip in. */
export function SlotFiller({ clip }: { clip: Clip }) {
  const asset = useEditor((s) => (clip.type === "image" ? s.project.assets.find((a) => a.id === clip.assetId) : undefined));
  const left = useEditor((s) => emptySlots(s.project).length);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!asset || asset.source !== "placeholder") return null;

  const pick = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const a = await importFile(file);
      if (a.kind !== "video" && a.kind !== "image") throw new Error("ใช้ได้เฉพาะวิดีโอหรือรูปภาพ");
      useEditor.getState().commit(
        (p) =>
          a.kind === "video"
            ? fillSlot(p, clip.id, a)
            : { ...p, assets: [...p.assets, a], clips: p.clips.map((c) => (c.id === clip.id && c.type === "image" ? { ...c, assetId: a.id, name: a.name } : c)) },
        { select: [] },
      );
      ensureSignals(a);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="m-3 rounded-xl bg-ed-panel-2 p-3 ring-1 ring-ed-line">
      <p className="text-[11px] text-ed-muted">
        ช่องที่ {(asset.slot?.index ?? 0) + 1} · เหลือช่องว่าง {left} ช่อง
      </p>
      <p className="mt-1 text-sm font-semibold text-ed-text">{asset.slot?.label}</p>
      {asset.slot?.hint && <p className="mt-0.5 text-[12px] leading-relaxed text-n-700">{asset.slot.hint}</p>}
      <input
        ref={input}
        type="file"
        accept="video/*,image/*,.mov,.mp4,.m4v,.webm"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void pick(f);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ed-text py-2 text-[13px] font-semibold text-white transition-colors hover:bg-n-700 disabled:opacity-50"
      >
        <Upload size={14} /> {busy ? "กำลังใส่คลิป…" : "แทนที่ด้วยคลิปของฉัน"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-bad">{error}</p>}
    </div>
  );
}

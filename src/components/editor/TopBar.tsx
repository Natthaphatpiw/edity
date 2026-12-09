"use client";

import Link from "next/link";
import { ArrowLeft, Download, Redo2, Undo2 } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { ASPECT_SIZES, type AspectRatio } from "@/lib/editor/types";
import { BRAND } from "@/lib/brand";
import { IconButton } from "./ui";

export function TopBar({ saved }: { saved: boolean }) {
  const name = useEditor((s) => s.project.name);
  const aspect = useEditor((s) => s.project.aspectRatio);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const { undo, redo, commit, setExportOpen } = useEditor.getState();

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-ed-line bg-ed-panel px-3">
      <Link href="/" className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm text-ed-muted hover:bg-white/10 hover:text-white">
        <ArrowLeft size={15} />
        <span className="font-semibold text-white">{BRAND.short}</span>
      </Link>
      <span className="h-5 w-px bg-ed-line" />
      <input
        aria-label="ชื่อโปรเจกต์"
        value={name}
        onChange={(e) => useEditor.setState((s) => ({ project: { ...s.project, name: e.target.value } }))}
        className="w-48 rounded-md bg-transparent px-2 py-1 text-sm outline-none hover:bg-white/5 focus:bg-white/10"
      />
      <span className="text-[11px] text-ed-muted">{saved ? "บันทึกในเครื่องแล้ว" : "กำลังบันทึก…"}</span>

      <div className="ml-auto flex items-center gap-1">
        <IconButton label="ย้อนกลับ (Ctrl+Z)" onClick={undo} disabled={!canUndo}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label="ทำซ้ำ (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo}>
          <Redo2 size={16} />
        </IconButton>
        <select
          aria-label="อัตราส่วนภาพ"
          value={aspect}
          onChange={(e) => commit((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
          className="ml-2 rounded-lg border border-ed-line bg-ed-panel-2 px-2 py-1 text-xs outline-none"
        >
          {Object.entries(ASPECT_SIZES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="ml-2 flex items-center gap-1.5 rounded-lg bg-ed-accent px-3 py-1.5 text-sm font-semibold text-black transition hover:brightness-110"
        >
          <Download size={15} /> ส่งออก
        </button>
      </div>
    </header>
  );
}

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
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-ed-line bg-ed-panel px-2 sm:gap-3 sm:px-3">
      <Link href="/" className="flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-sm text-ed-muted hover:bg-white/10 hover:text-white">
        <ArrowLeft size={15} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/edity-wordmark-light@2x.png" alt={BRAND.short} className="hidden h-[18px] w-auto sm:block" />
      </Link>
      <span className="hidden h-5 w-px bg-ed-line sm:inline-block" />
      <input
        aria-label="ชื่อโปรเจกต์"
        value={name}
        onChange={(e) => useEditor.setState((s) => ({ project: { ...s.project, name: e.target.value } }))}
        className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-xs outline-none hover:bg-white/5 focus:bg-white/10 sm:w-48 sm:flex-none sm:px-2 sm:text-sm"
      />
      <span className="hidden text-[11px] text-ed-muted md:inline">{saved ? "บันทึกในเครื่องแล้ว" : "กำลังบันทึก…"}</span>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <div className="hidden items-center gap-1 sm:flex">
          <IconButton label="ย้อนกลับ (Ctrl+Z)" onClick={undo} disabled={!canUndo}>
            <Undo2 size={16} />
          </IconButton>
          <IconButton label="ทำซ้ำ (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo}>
            <Redo2 size={16} />
          </IconButton>
        </div>
        <select
          aria-label="อัตราส่วนภาพ"
          value={aspect}
          onChange={(e) => commit((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
          className="h-8 rounded-lg border border-ed-line bg-ed-panel-2 px-1.5 text-xs outline-none sm:hidden"
        >
          {Object.keys(ASPECT_SIZES).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          aria-label="อัตราส่วนภาพ"
          value={aspect}
          onChange={(e) => commit((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
          className="ml-2 hidden rounded-lg border border-ed-line bg-ed-panel-2 px-2 py-1 text-xs outline-none sm:block"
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
          className="ml-1 flex items-center gap-1 rounded-lg bg-ed-accent px-2.5 py-1.5 text-xs font-semibold text-black transition hover:brightness-110 sm:ml-2 sm:gap-1.5 sm:px-3 sm:text-sm"
        >
          <Download size={14} className="sm:h-[15px] sm:w-[15px]" /> ส่งออก
        </button>
      </div>
    </header>
  );
}

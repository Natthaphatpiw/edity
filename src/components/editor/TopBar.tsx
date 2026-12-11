"use client";

import Link from "next/link";
import { ArrowLeft, Check, Download, Keyboard, MessageCircle, Redo2, Undo2 } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { useAssistant } from "@/lib/editor/assistant-store";
import { ASPECT_SIZES, type AspectRatio } from "@/lib/editor/types";
import { BRAND } from "@/lib/brand";
import { IconButton, btn, cx } from "./ui";

/** the project's frame shape, as one compact menu (used in the top bar and under the player) */
export function AspectSelect({ className, long }: { className?: string; long?: boolean }) {
  const aspect = useEditor((s) => s.project.aspectRatio);
  return (
    <select
      aria-label="สัดส่วนภาพ"
      title="สัดส่วนภาพ"
      value={aspect}
      onChange={(e) => useEditor.getState().commit((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
      className={cx(
        "h-10 cursor-pointer rounded-lg border border-ed-line bg-ed-panel px-2 text-xs text-ed-text outline-none transition-colors hover:border-n-400 focus:border-ed-accent lg:h-8",
        className,
      )}
    >
      {Object.entries(ASPECT_SIZES).map(([k, v]) => (
        <option key={k} value={k}>
          {long ? v.label : k}
        </option>
      ))}
    </select>
  );
}

export function TopBar({ saved }: { saved: boolean }) {
  const name = useEditor((s) => s.project.name);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const helperAway = useAssistant((s) => s.hidden);
  const { undo, redo, setExportOpen, setShortcutsOpen } = useEditor.getState();

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-ed-line bg-ed-panel px-2 sm:gap-2.5 sm:px-3">
      <Link
        href="/"
        title="กลับไป Edity"
        className="flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm text-n-700 transition-colors hover:bg-n-100 hover:text-ed-text lg:h-8 lg:min-w-0"
      >
        <ArrowLeft size={16} aria-hidden />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/edity-wordmark@2x.png" alt={`กลับไป ${BRAND.short}`} className="hidden h-[18px] w-auto sm:block" />
        <span className="sr-only sm:hidden">กลับไป {BRAND.short}</span>
      </Link>
      <span className="hidden h-5 w-px bg-ed-line sm:inline-block" aria-hidden />
      <input
        aria-label="ชื่อโปรเจกต์"
        title="แก้ชื่อโปรเจกต์"
        value={name}
        maxLength={80}
        onChange={(e) => useEditor.setState((s) => ({ project: { ...s.project, name: e.target.value } }))}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="h-10 min-w-0 flex-1 rounded-md bg-transparent px-2 text-[13px] font-medium lg:h-8 text-ed-text outline-none ring-1 ring-transparent transition hover:bg-n-100 focus:bg-ed-panel focus:ring-ed-accent sm:w-52 sm:flex-none sm:text-sm"
      />
      <span className="hidden items-center gap-1 text-xs text-ed-muted md:flex" role="status">
        {saved ? (
          <>
            <Check size={13} className="text-good" aria-hidden /> บันทึกในเครื่องแล้ว
          </>
        ) : (
          "กำลังบันทึก…"
        )}
      </span>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <div className="hidden items-center gap-0.5 lg:flex">
          <IconButton label="ย้อนกลับ" keys="mod+z" onClick={undo} disabled={!canUndo}>
            <Undo2 size={16} />
          </IconButton>
          <IconButton label="ทำซ้ำ" keys="mod+shift+z" onClick={redo} disabled={!canRedo}>
            <Redo2 size={16} />
          </IconButton>
          <IconButton label="คีย์ลัดทั้งหมด" keys="?" onClick={() => setShortcutsOpen(true)}>
            <Keyboard size={16} />
          </IconButton>
        </div>
        {helperAway && (
          <button
            type="button"
            onClick={() => useAssistant.getState().show()}
            aria-label="เรียกน้อง Edity กลับมา"
            title="เรียกน้อง Edity ผู้ช่วยตัดต่อกลับมา"
            className={cx(btn.sky, "h-10 px-2.5 lg:h-8")}
          >
            <MessageCircle size={15} aria-hidden />
            <span className="hidden md:inline">เรียกน้อง Edity</span>
          </button>
        )}
        <AspectSelect className="sm:hidden" />
        <AspectSelect long className="hidden max-w-44 sm:block" />
        <button type="button" onClick={() => setExportOpen(true)} title="ส่งออกวิดีโอ" className={cx(btn.ink, "h-10 px-3.5 lg:h-8")}>
          <Download size={15} aria-hidden /> ส่งออก
        </button>
      </div>
    </header>
  );
}

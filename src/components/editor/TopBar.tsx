"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ChevronLeft, FolderOpen, Keyboard, MessageCircle, Redo2, Undo2 } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { useAssistant } from "@/lib/editor/assistant-store";
import { ASPECT_SIZES, type AspectRatio } from "@/lib/editor/types";
import { BRAND } from "@/lib/brand";
import { btn, cx, keyLabel, useMod } from "./ui";
import { ProjectsDialog, useStanding } from "./Projects";
import { press } from "@/components/ui/Button";

/** the project's frame shape, as one compact menu under the player */
export function AspectSelect({ className }: { className?: string }) {
  const aspect = useEditor((s) => s.project.aspectRatio);
  return (
    <select
      aria-label="สัดส่วนภาพ"
      title="สัดส่วนภาพ"
      value={aspect}
      onChange={(e) => useEditor.getState().commit((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
      className={cx(
        "tnum h-9 shrink-0 cursor-pointer appearance-none rounded-full bg-white px-3.5 text-center text-xs text-ed-text shadow-raise outline-none transition-colors hover:bg-raise-hover focus-visible:ring-2 focus-visible:ring-ed-accent pointer-coarse:h-11 pointer-coarse:text-sm",
        className,
      )}
    >
      {Object.keys(ASPECT_SIZES).map((k) => (
        <option key={k} value={k}>
          {k}
        </option>
      ))}
    </select>
  );
}

const round = `grid size-11 shrink-0 place-items-center rounded-full bg-white text-ed-text shadow-raise hover:bg-raise-hover ${press} disabled:pointer-events-none disabled:text-n-400 short:size-10`;

function RoundButton({ label, keys, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; keys: string }) {
  const mod = useMod();
  return <button type="button" aria-label={label} title={`${label} (${keyLabel(keys, mod)})`} className={cx(round, className)} {...rest} />;
}

export function TopBar({ saved }: { saved: boolean | null }) {
  const name = useEditor((s) => s.project.name);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const helperAway = useAssistant((s) => s.hidden);
  const [listOpen, setListOpen] = useState(false);
  const standing = useStanding();
  const { undo, redo, setExportOpen, setShortcutsOpen } = useEditor.getState();

  return (
    <header className="grid h-15 shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-3 short:h-13 dock:h-16 dock:gap-4">
      <div className="flex items-center gap-1.5 dock:gap-2">
        <Link href="/" aria-label={`กลับไป ${BRAND.short}`} title={`กลับไป ${BRAND.short}`} className={round}>
          <ChevronLeft size={20} aria-hidden />
        </Link>
        <button type="button" aria-label="โปรเจกต์ของฉัน" title="โปรเจกต์ของฉัน" onClick={() => setListOpen(true)} className={cx(round, "undock:hidden")}>
          <FolderOpen size={18} aria-hidden />
        </button>
        <RoundButton label="ย้อนกลับ" keys="mod+z" onClick={undo} disabled={!canUndo}>
          <Undo2 size={18} />
        </RoundButton>
        <RoundButton label="ทำซ้ำ" keys="mod+shift+z" onClick={redo} disabled={!canRedo}>
          <Redo2 size={18} />
        </RoundButton>
        <RoundButton label="คีย์ลัดทั้งหมด" keys="?" onClick={() => setShortcutsOpen(true)} className="undock:hidden">
          <Keyboard size={18} />
        </RoundButton>
      </div>

      <div className="flex min-w-0 flex-col items-center">
        <input
          aria-label="ชื่อโปรเจกต์"
          title="แก้ชื่อโปรเจกต์"
          value={name}
          maxLength={80}
          onChange={(e) => useEditor.setState((s) => ({ project: { ...s.project, name: e.target.value } }))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="h-9 w-full min-w-0 max-w-96 pointer-coarse:h-11 truncate undock:hidden rounded-full bg-transparent px-3 text-center text-base font-medium text-ed-text outline-none transition-colors [field-sizing:content] hover:bg-white/60 focus:bg-white focus:ring-1 focus:ring-ed-accent"
        />
        {/* a small screen has no room for both: the name opens the list, and is changed there */}
        <button type="button" onClick={() => setListOpen(true)} aria-label={`โปรเจกต์ ${name || "ยังไม่ตั้งชื่อ"} เปิดรายการโปรเจกต์`} className="flex h-11 max-w-full items-center gap-1 rounded-full px-2 text-base font-medium hover:bg-white/60 dock:hidden">
          <span className="truncate">{name || "ยังไม่ตั้งชื่อ"}</span>
          <ChevronDown size={16} className="shrink-0 text-n-700" aria-hidden />
        </button>
        <span className="-mt-1 hidden text-xs leading-4 text-n-700 dock:block" role="status">
          {saved === null ? "ยังไม่ได้บันทึก" : saved ? (standing ?? "บันทึกในเครื่องแล้ว") : "กำลังบันทึก…"}
        </span>
      </div>

      <div className="flex items-center justify-end gap-1.5 dock:gap-2">
        {helperAway && (
          <span className="short:hidden">
            <button type="button" onClick={() => useAssistant.getState().show()} aria-label="เรียกน้อง Edity กลับมา" title="เรียกน้อง Edity ผู้ช่วยตัดต่อกลับมา" className={cx(round, "xl:w-auto xl:px-4")}>
              <span className="flex items-center gap-1.5 text-sm">
                <MessageCircle size={18} aria-hidden />
                <span className="hidden xl:inline">เรียกน้อง Edity</span>
              </span>
            </button>
          </span>
        )}
        {/* no room for the helper to stand on a screen this short: it is called from here instead */}
        <button type="button" onClick={() => useAssistant.getState().setOpen(true)} aria-label="คุยกับน้อง Edity ผู้ช่วยตัดต่อ" className={cx(round, "hidden short:grid")}>
          <MessageCircle size={18} aria-hidden />
        </button>
        <button type="button" onClick={() => setExportOpen(true)} title="ส่งออกวิดีโอ" className={cx(btn.ink, "h-11 whitespace-nowrap px-4 text-base font-medium sm:px-5 short:h-10")}>
          ส่งออก
        </button>
      </div>
      {listOpen && <ProjectsDialog onClose={() => setListOpen(false)} />}
    </header>
  );
}

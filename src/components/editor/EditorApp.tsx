"use client";

import { useEffect, useRef, useState } from "react";
import { Film, LayoutGrid, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { useAIChat } from "@/lib/ai/chat-store";
import { loadProject, saveProject } from "@/lib/editor/persist";
import { createProject, projectDuration } from "@/lib/editor/ops";
import { useIntake } from "@/lib/studio/intake";
import { TopBar } from "./TopBar";
import { SidePanel } from "./SidePanel";
import { Preview } from "./Preview";
import { Timeline } from "./Timeline";
import { Inspector } from "./Inspector";
import { AIChat } from "./AIChat";
import { ExportDialog } from "./ExportDialog";
import { deleteSelection, duplicateSelection, ensureSignals, importFiles, splitSelectionAtPlayhead } from "./actions";
import { ensureVideoFonts } from "./fonts-client";
import { cx } from "./ui";

type MobileSheet = "none" | "tools" | "ai" | "inspector";

/** the import started by a desk hand-off, while it runs */
let handOff: Promise<unknown> | null = null;

export function EditorApp() {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(true);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>("none");

  const rightTab = useEditor((s) => s.rightTab);
  const setRightTab = useEditor((s) => s.setRightTab);
  const nSel = useEditor((s) => s.selection.length);
  const aiBusy = useAIChat((s) => s.busy);
  const pendingClarify = useAIChat((s) => s.pendingClarify);
  const effectiveSheet: MobileSheet = pendingClarify ? "ai" : mobileSheet;
  const effectiveRightTab = pendingClarify ? "ai" : rightTab;

  // restore last project (IndexedDB blobs + localStorage JSON) after mount
  useEffect(() => {
    let alive = true;
    void ensureVideoFonts();
    // "ตัดต่อเองใน Editor" from the desk: start a fresh project with the chosen clips
    const handed = useIntake.getState().pending?.manual ? useIntake.getState().take() : null;
    if (handed) {
      useEditor.getState().replaceProject({
        ...createProject(handed.footage[0]?.name.replace(/\.[^.]+$/, "") || "คลิปใหม่"),
        aspectRatio: handed.platform === "lemon8" ? "3:4" : "9:16",
      });
      const run = importFiles(handed.footage, { addToTimeline: true }).finally(() => {
        if (handOff === run) handOff = null;
      });
      handOff = run;
    }
    // (dev mounts twice: the second pass waits for the same import instead of loading the old project)
    if (handOff) {
      void handOff.finally(() => alive && setReady(true));
      return () => {
        alive = false;
      };
    }
    // coming from the quick-create screen: the project is already in memory (keep its undo history)
    const current = useEditor.getState().project;
    if (current.assets.length > 0) {
      current.assets.forEach(ensureSignals);
      queueMicrotask(() => alive && setReady(true));
      return () => {
        alive = false;
      };
    }
    loadProject()
      .then((p) => {
        if (!alive) return;
        if (p) {
          useEditor.getState().replaceProject(p);
          p.assets.forEach(ensureSignals);
        }
      })
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // debounced autosave
  const project = useEditor((s) => s.project);
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false;
      return;
    }
    setSaved(false);
    const t = setTimeout(() => {
      saveProject(project);
      setSaved(true);
    }, 600);
    return () => clearTimeout(t);
  }, [project, ready]);

  useShortcuts();

  const toggleMobileSheet = (target: MobileSheet) => {
    if (target === "none" || mobileSheet === target) {
      setMobileSheet("none");
      return;
    }
    if (target === "ai") setRightTab("ai");
    if (target === "inspector") setRightTab("inspector");
    setMobileSheet(target);
  };

  if (!ready) {
    return (
      <div className="grid h-dvh place-items-center bg-ed-bg text-ed-muted">
        <div className="flex items-center gap-2 text-sm">
          <span className="h-2 w-2 animate-ping rounded-full bg-ed-accent" /> กำลังเปิดห้องตัดต่อ…
        </div>
      </div>
    );
  }

  const rightOpenOnMobile = effectiveSheet === "ai" || effectiveSheet === "inspector";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ed-bg text-ed-text">
      <TopBar saved={saved} />

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Tools Rail (desktop sidebar / mobile bottom sheet) */}
        <aside
          className={cx(
            "bg-ed-panel lg:static lg:z-auto lg:flex lg:h-auto lg:w-auto lg:shrink-0 lg:flex-row lg:rounded-none lg:border-r lg:border-t-0 lg:border-ed-line lg:shadow-none",
            effectiveSheet === "tools"
              ? "fixed inset-x-0 bottom-14 z-40 flex h-[54dvh] flex-col rounded-t-2xl border-t border-ed-line shadow-[0_-12px_40px_rgba(0,0,0,0.55)]"
              : "hidden",
          )}
        >
          <SheetBar title="เครื่องมือ" onClose={() => setMobileSheet("none")} />
          <div className="min-h-0 flex-1 lg:h-full">
            <SidePanel
              onOpenAI={() => {
                setRightTab("ai");
                setMobileSheet("ai");
              }}
            />
          </div>
        </aside>

        {/* Center Preview (always visible on both desktop & mobile) */}
        <main className="min-h-0 min-w-0 flex-1">
          <Preview />
        </main>

        {/* Right Panel: AI Chat + Inspector (desktop sidebar / mobile bottom sheet) */}
        <aside
          className={cx(
            "flex-col bg-ed-panel lg:static lg:z-auto lg:flex lg:h-auto lg:w-[360px] lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:border-ed-line lg:shadow-none max-xl:lg:w-[320px]",
            rightOpenOnMobile
              ? cx(
                  "fixed inset-x-0 bottom-14 z-40 flex rounded-t-2xl border-t border-ed-line shadow-[0_-12px_40px_rgba(0,0,0,0.55)]",
                  effectiveSheet === "ai" ? "h-[68dvh]" : "h-[52dvh]",
                )
              : "hidden",
          )}
        >
          <SheetBar
            title={effectiveRightTab === "ai" ? "ผู้ช่วยตัดต่อ" : nSel ? `คุณสมบัติ (${nSel})` : "คุณสมบัติ"}
            onClose={() => setMobileSheet("none")}
          />
          <div className="hidden shrink-0 gap-1 border-b border-ed-line p-1.5 lg:flex" role="tablist">
            {(
              [
                ["ai", "ผู้ช่วย AI", Sparkles],
                ["inspector", nSel ? `คุณสมบัติ (${nSel})` : "คุณสมบัติ", SlidersHorizontal],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={effectiveRightTab === id}
                type="button"
                onClick={() => setRightTab(id)}
                className={cx(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition",
                  effectiveRightTab === id ? "bg-white/10 text-white" : "text-ed-muted hover:text-white",
                )}
              >
                <Icon size={14} className={id === "ai" && effectiveRightTab === id ? "text-ed-accent" : undefined} /> {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {/* keep the chat mounted so a running AI job survives tab & viewport switches */}
            <div className={cx("h-full", effectiveRightTab !== "ai" && "hidden")}>
              <AIChat />
            </div>
            {effectiveRightTab === "inspector" && (
              <div className="ed-scroll h-full overflow-y-auto">
                <Inspector />
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Timeline */}
      <div className="h-[205px] shrink-0 sm:h-[240px] lg:h-[290px]">
        <Timeline />
      </div>

      {/* Mobile Bottom Dock (< lg) */}
      <nav
        aria-label="แถบเครื่องมือมือถือ"
        className="z-50 flex h-14 shrink-0 items-center justify-around border-t border-ed-line bg-ed-panel px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <DockButton
          icon={Film}
          label="ไทม์ไลน์"
          active={effectiveSheet === "none"}
          onClick={() => setMobileSheet("none")}
        />
        <DockButton
          icon={LayoutGrid}
          label="เครื่องมือ"
          active={effectiveSheet === "tools"}
          onClick={() => toggleMobileSheet("tools")}
        />
        <DockButton
          icon={Sparkles}
          label="ผู้ช่วย AI"
          active={effectiveSheet === "ai"}
          dot={aiBusy || !!pendingClarify}
          onClick={() => toggleMobileSheet("ai")}
        />
        <DockButton
          icon={SlidersHorizontal}
          label="คุณสมบัติ"
          active={effectiveSheet === "inspector"}
          badge={nSel > 0 ? nSel : undefined}
          onClick={() => toggleMobileSheet("inspector")}
        />
      </nav>

      <ExportDialog />
    </div>
  );
}

function SheetBar({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-ed-line px-4 py-2 lg:hidden">
      <div className="flex items-center gap-2">
        <span className="h-1 w-7 rounded-full bg-white/20" aria-hidden />
        <span className="text-xs font-semibold text-white">{title}</span>
      </div>
      <button
        type="button"
        aria-label="ปิดหน้าต่าง"
        onClick={onClose}
        className="grid h-7 w-7 place-items-center rounded-lg text-ed-muted hover:bg-white/10 hover:text-white"
      >
        <X size={15} />
      </button>
    </div>
  );
}

function DockButton({
  icon: Icon,
  label,
  active,
  badge,
  dot,
  onClick,
}: {
  icon: typeof Film;
  label: string;
  active: boolean;
  badge?: number;
  dot?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "relative flex min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-medium transition",
        active ? "bg-white/10 text-ed-accent" : "text-ed-muted hover:text-white",
      )}
    >
      <span className="relative">
        <Icon size={18} />
        {dot && <span className="absolute -right-1 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-ed-accent" />}
        {badge !== undefined && (
          <span className="absolute -right-2.5 -top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-ed-select px-0.5 text-[9px] font-bold text-black">
            {badge}
          </span>
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      const s = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && k === "y") {
        e.preventDefault();
        s.redo();
      } else if (mod && k === "d") {
        e.preventDefault();
        duplicateSelection();
      } else if (mod && k === "e") {
        e.preventDefault();
        s.setExportOpen(true);
      } else if (mod) {
        return;
      } else if (e.key === " ") {
        e.preventDefault();
        if (!s.playing && s.currentTime >= projectDuration(s.project) - 0.05) s.setTime(0);
        s.setPlaying(!s.playing);
      } else if (k === "s") {
        e.preventDefault();
        splitSelectionAtPlayhead();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 1 / s.project.fps;
        s.setTime(s.currentTime + (e.key === "ArrowLeft" ? -step : step));
      } else if (e.key === "Home") {
        s.setTime(0);
      } else if (e.key === "End") {
        s.setTime(projectDuration(s.project));
      } else if (e.key === "Escape") {
        s.select([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

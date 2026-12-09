"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, SlidersHorizontal } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { loadProject, saveProject } from "@/lib/editor/persist";
import { projectDuration } from "@/lib/editor/ops";
import { TopBar } from "./TopBar";
import { SidePanel } from "./SidePanel";
import { Preview } from "./Preview";
import { Timeline } from "./Timeline";
import { Inspector } from "./Inspector";
import { AIChat } from "./AIChat";
import { ExportDialog } from "./ExportDialog";
import { deleteSelection, duplicateSelection, ensureSignals, splitSelectionAtPlayhead } from "./actions";
import { ensureVideoFonts } from "./fonts-client";
import { cx } from "./ui";

export function EditorApp() {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(true);

  // restore last project (IndexedDB blobs + localStorage JSON) after mount
  useEffect(() => {
    let alive = true;
    void ensureVideoFonts();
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

  if (!ready) {
    return (
      <div className="grid h-dvh place-items-center bg-ed-bg text-ed-muted">
        <div className="flex items-center gap-2 text-sm">
          <span className="h-2 w-2 animate-ping rounded-full bg-ed-accent" /> กำลังเปิดห้องตัดต่อ…
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ed-bg text-ed-text">
      <TopBar saved={saved} />
      <div className="flex min-h-0 flex-1">
        <aside className="shrink-0 border-r border-ed-line bg-ed-panel">
          <SidePanel />
        </aside>
        <main className="min-w-0 flex-1">
          <Preview />
        </main>
        <RightPanel />
      </div>
      <div className="h-[290px] shrink-0">
        <Timeline />
      </div>
      <ExportDialog />
    </div>
  );
}

function RightPanel() {
  const tab = useEditor((s) => s.rightTab);
  const setTab = useEditor((s) => s.setRightTab);
  const nSel = useEditor((s) => s.selection.length);
  return (
    <aside className="flex w-[360px] shrink-0 flex-col border-l border-ed-line bg-ed-panel max-xl:w-[320px]">
      <div className="flex shrink-0 gap-1 border-b border-ed-line p-1.5" role="tablist">
        {(
          [
            ["ai", "ผู้ช่วย AI", Sparkles],
            ["inspector", nSel ? `คุณสมบัติ (${nSel})` : "คุณสมบัติ", SlidersHorizontal],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={cx(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition",
              tab === id ? "bg-white/10 text-white" : "text-ed-muted hover:text-white",
            )}
          >
            <Icon size={14} className={id === "ai" && tab === id ? "text-ed-accent" : undefined} /> {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        {/* keep the chat mounted so a running AI job survives tab switches */}
        <div className={cx("h-full", tab !== "ai" && "hidden")}>
          <AIChat />
        </div>
        {tab === "inspector" && (
          <div className="ed-scroll h-full overflow-y-auto">
            <Inspector />
          </div>
        )}
      </div>
    </aside>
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

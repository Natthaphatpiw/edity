"use client";

import { track } from "@/lib/site/track";
import { useEffect, useRef, useState } from "react";
import { Film, LayoutGrid, SlidersHorizontal, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { useAIChat } from "@/lib/ai/chat-store";
import { useAssistant } from "@/lib/editor/assistant-store";
import { loadProject, saveProject } from "@/lib/editor/persist";
import { createProject } from "@/lib/editor/ops";
import { useIntake } from "@/lib/studio/intake";
import { TopBar } from "./TopBar";
import { SidePanel } from "./SidePanel";
import { Preview } from "./Preview";
import { Timeline } from "./Timeline";
import { Inspector } from "./Inspector";
import { Assistant } from "./Assistant";
import { ExportDialog } from "./ExportDialog";
import { ShortcutsSheet } from "./ShortcutsSheet";
import { ensureSignals, importFiles } from "./actions";
import { useShortcuts } from "./shortcuts";
import { ensureVideoFonts } from "./fonts-client";
import { cx } from "./ui";

type MobileSheet = "none" | "tools" | "inspector";

/** the import started by a desk hand-off, while it runs */
let handOff: Promise<unknown> | null = null;

export function EditorApp() {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(true);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>("none");

  const nSel = useEditor((s) => s.selection.length);

  // when the AI has a question for the user, bring the helper's chat forward (it used to switch to the AI tab)
  useEffect(
    () =>
      useAIChat.subscribe((s, prev) => {
        if (s.pendingClarify && !prev.pendingClarify) useAssistant.getState().setOpen(true);
      }),
    [],
  );

  // restore last project (IndexedDB blobs + localStorage JSON) after mount
  useEffect(() => {
    let alive = true;
    track("editor_open");
    void ensureVideoFonts();
    // "ตัดต่อเองใน Editor" from the desk: start a fresh project with the chosen clips
    const handed = useIntake.getState().pending?.manual ? useIntake.getState().take() : null;
    if (handed) {
      useEditor.getState().replaceProject({
        ...createProject(handed.footage[0]?.name.replace(/\.[^.]+$/, "") || "คลิปใหม่"),
        aspectRatio: handed.platform === "lemon8" ? "3:4" : "9:16",
      });
      // pictures & secondary overlay clips picked at the desk come along into the media bin
      const extras = [...(handed.pictures ?? []), ...(handed.overlays ?? [])];
      const run = importFiles(handed.footage, { addToTimeline: true })
        .then(() => (extras.length ? importFiles(extras, { addToTimeline: false }) : undefined))
        .finally(() => {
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

  const toggleMobileSheet = (target: MobileSheet) => setMobileSheet(mobileSheet === target ? "none" : target);

  if (!ready) {
    return (
      <div className="grid h-dvh place-items-center bg-ed-bg text-ed-muted" role="status">
        <div className="flex items-center gap-2.5 text-sm">
          <span className="h-2 w-2 animate-pulse rounded-full bg-ed-accent" aria-hidden /> กำลังเปิดห้องตัดต่อ…
        </div>
      </div>
    );
  }

  const sheet = "fixed inset-x-0 bottom-14 z-40 flex flex-col rounded-t-2xl border-t border-ed-line shadow-[0_-10px_32px_-12px_rgb(22_25_29/0.28)]";
  const docked = "lg:static lg:z-auto lg:flex lg:h-auto lg:shrink-0 lg:rounded-none lg:border-t-0 lg:shadow-none";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ed-bg text-ed-text">
      <TopBar saved={saved} />

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* upper left: the library (a sheet on small screens) */}
        <aside
          aria-label="คลัง"
          className={cx("flex-col bg-ed-panel lg:w-[320px] lg:border-r lg:border-ed-line xl:w-[392px]", docked, mobileSheet === "tools" ? cx(sheet, "h-[56dvh]") : "hidden")}
        >
          <SheetBar title="คลัง" onClose={() => setMobileSheet("none")} />
          <div className="min-h-0 min-w-0 flex-1">
            <SidePanel />
          </div>
        </aside>

        {/* centre: the player, always on screen */}
        <main className="min-h-0 min-w-0 flex-1">
          <Preview />
        </main>

        {/* right: tools for whatever is selected (a sheet on small screens) */}
        <aside
          aria-label="ปรับแต่ง"
          className={cx("flex-col bg-ed-panel lg:w-[300px] lg:border-l lg:border-ed-line xl:w-[340px]", docked, mobileSheet === "inspector" ? cx(sheet, "h-[54dvh]") : "hidden")}
        >
          <SheetBar title={nSel ? `ปรับแต่ง (${nSel} ชิ้น)` : "รายละเอียดโปรเจกต์"} onClose={() => setMobileSheet("none")} />
          <div className="min-h-0 flex-1">
            <Inspector />
          </div>
        </aside>
      </div>

      <div className="h-[232px] shrink-0 sm:h-[260px] lg:h-[296px]">
        <Timeline />
      </div>

      {/* small screens: the library and the inspector open as sheets from this bar */}
      <nav aria-label="แผงของห้องตัดต่อ" className="z-50 flex h-14 shrink-0 items-stretch justify-around border-t border-ed-line bg-ed-panel px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <DockButton icon={Film} label="ไทม์ไลน์" active={mobileSheet === "none"} onClick={() => setMobileSheet("none")} />
        <DockButton icon={LayoutGrid} label="คลัง" active={mobileSheet === "tools"} onClick={() => toggleMobileSheet("tools")} />
        <DockButton icon={SlidersHorizontal} label="ปรับแต่ง" active={mobileSheet === "inspector"} badge={nSel > 0 ? nSel : undefined} onClick={() => toggleMobileSheet("inspector")} />
      </nav>

      <ExportDialog />
      <ShortcutsSheet />
      <Assistant />
    </div>
  );
}

function SheetBar({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-between border-b border-ed-line py-1 pl-4 pr-1.5 lg:hidden">
      <span className="text-[13px] font-semibold text-ed-text">{title}</span>
      <button type="button" aria-label={`ปิด${title}`} onClick={onClose} className="grid h-10 w-10 place-items-center rounded-lg text-n-700 hover:bg-n-100 hover:text-ed-text">
        <X size={16} />
      </button>
    </div>
  );
}

function DockButton({ icon: Icon, label, active, badge, onClick }: { icon: typeof Film; label: string; active: boolean; badge?: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx("relative flex min-w-[84px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors", active ? "text-ed-text" : "text-ed-muted hover:text-ed-text")}
    >
      <span className={cx("relative grid h-7 w-12 place-items-center rounded-full", active && "bg-lime-tint")}>
        <Icon size={18} strokeWidth={active ? 2.4 : 2} aria-hidden />
        {badge !== undefined && (
          <span className="absolute -top-0.5 right-0 grid h-4 min-w-4 place-items-center rounded-full bg-ed-select px-1 text-[10px] font-semibold text-white">{badge}</span>
        )}
      </span>
      <span>{label}</span>
    </button>
  );
}

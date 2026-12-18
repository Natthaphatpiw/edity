"use client";

import { track } from "@/lib/site/track";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { goOnHere, useAIChat } from "@/lib/ai/chat-store";
import { useAssistant } from "@/lib/editor/assistant-store";
import { useSession } from "@/lib/api/session";
import { currentDraft, loadProject, saveProject } from "@/lib/editor/persist";
import { keep, useProjects } from "@/lib/editor/projects";
import { bringFiles, syncProjects, syncSoon } from "@/lib/editor/cloud";
import { createProject, uid } from "@/lib/editor/ops";
import { useIntake } from "@/lib/studio/intake";
import { TopBar } from "./TopBar";
import { SidePanel } from "./SidePanel";
import { placedPictures } from "./AIImageTab";
import { ToolDock, ToolRail, toolLabel, type LibraryPage } from "./tools";
import { Preview } from "./Preview";
import { Timeline } from "./Timeline";
import { Inspector } from "./Inspector";
import { Assistant } from "./Assistant";
import { ExportDialog } from "./ExportDialog";
import { Gaps } from "./Gaps";
import { ShortcutsSheet } from "./ShortcutsSheet";
import { editorApi, ensureSignals, importFiles } from "./actions";
import { useShortcuts } from "./shortcuts";
import { ensureVideoFonts } from "./fonts-client";
import { cx } from "./ui";

type MobileSheet = "none" | "tools" | "inspector";

/** the import started by a desk hand-off, while it runs */
let handOff: Promise<unknown> | null = null;

export function EditorApp() {
  const accountReady = useSession((s) => s.ready);
  const userId = useSession((s) => s.user?.id);
  if (!accountReady) return <div role="status">กำลังเปิดร่าง…</div>;
  return <AccountEditor key={userId ? "user:" + userId : "guest"} />;
}

function AccountEditor() {
  const [scope] = useState(currentDraft);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<boolean | null>(true);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>("none");
  const [page, setPage] = useState<LibraryPage>("media");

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
    // the list of the account that was here before is not this one's
    useProjects.setState({ cards: null, busy: {}, sync: "off", max: undefined });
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
    if (current.assets.length > 0 || current.clips.length > 0) {
      current.assets.forEach(ensureSignals);
      queueMicrotask(() => alive && setReady(true));
      return () => {
        alive = false;
      };
    }
    loadProject(scope)
      .then((p) => {
        if (!alive) return;
        if (!p) {
          // every project starts under an id of its own: the one a fresh page has is the same everywhere
          useEditor.setState((s) => ({ project: { ...s.project, id: uid("prj") } }));
          return;
        }
        const own = p.id === "prj_initial" ? { ...p, id: uid("prj") } : p;
        useEditor.getState().replaceProject(own);
        // a draft from before there was a list gets its line in it
        void (own === p ? keep(p, scope) : saveProject(own, scope));
        if (own.assets.some((a) => a.source === "upload" && !a.url)) void bringFiles(own.id).catch(() => undefined);
      })
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [scope]);

  // what น้อง Edity was doing when this page was closed goes on, in its chat
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    void goOnHere().then((found) => {
      if (found && alive) useAssistant.getState().setOpen(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);

  // and so does a picture that was being made for this project; its page shows how it stands
  const projectId = useEditor((s) => s.project.id);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    void placedPictures.open(projectId).then((found) => {
      if (!found || !alive) return;
      setPage("ai-image");
      setMobileSheet("tools");
    });
    return () => {
      alive = false;
    };
  }, [ready, projectId]);

  // the sound of a clip is read once its file is here
  const assets = useEditor((s) => s.project.assets);
  useEffect(() => {
    if (ready) assets.forEach(ensureSignals);
  }, [assets, ready]);

  // in step with the account: when the editor opens, when somebody comes back to it, and after a change
  useEffect(() => {
    if (!ready) return;
    void syncProjects();
    let last = Date.now();
    const back = () => {
      if (document.hidden) return syncSoon(0);
      if (Date.now() - last < 15_000) return;
      last = Date.now();
      void syncProjects();
    };
    const online = () => void syncProjects();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
      window.removeEventListener("online", online);
    };
  }, [ready]);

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
    let live = true;
    let started = false;
    const flush = () => {
      if (started) return;
      started = true;
      void saveProject(project, scope).then((ok) => {
        if (live) setSaved(ok ? true : null);
        if (ok) syncSoon();
      });
    };
    const hide = () => { if (document.hidden) flush(); };
    const t = setTimeout(flush, 600);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => {
      live = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
      if (useEditor.getState().project === project || scope !== currentDraft()) flush();
    };
  }, [project, ready, scope]);

  useShortcuts();

  useEffect(() => {
    editorApi.openInspector = () => setMobileSheet("inspector");
    return () => {
      editorApi.openInspector = undefined;
    };
  }, []);

  /** on a phone a tool opens its page as a sheet; the same tool again puts it away */
  const openPage = (p: LibraryPage) => {
    setMobileSheet(mobileSheet === "tools" && page === p ? "none" : "tools");
    setPage(p);
  };

  if (!ready) {
    return (
      <main className="ed-ground flex h-dvh flex-col gap-3 p-3" role="status" aria-label="กำลังเปิดห้องตัดต่อ">
        <div className="flex h-10 items-center justify-between">
          <span className="size-11 rounded-full bg-white/80" />
          <span className="text-sm text-n-700">กำลังเปิดห้องตัดต่อ…</span>
          <span className="h-11 w-24 rounded-full bg-white/80" />
        </div>
        <div className="flex min-h-0 flex-1 animate-pulse gap-3 motion-reduce:animate-none">
          <span className="hidden w-40 rounded-3xl bg-white/80 dock:block" />
          <span className="hidden w-72 rounded-3xl bg-white/80 dock:block" />
          <span className="flex-1 rounded-3xl bg-white/50" />
          <span className="hidden w-80 rounded-3xl bg-white/80 dock:block" />
        </div>
        <span className="h-64 animate-pulse rounded-3xl bg-white/80 motion-reduce:animate-none" />
      </main>
    );
  }

  // a sheet rises from the bottom dock. On a phone held sideways it takes the timeline's place, so the picture stays in view
  const sheet =
    "fixed inset-x-2 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 flex flex-col overflow-clip shadow-lift short:inset-x-auto short:right-2 short:left-[calc(var(--player)+0.5rem)] short:bottom-16 short:top-14 short:h-auto";
  const docked = "dock:static dock:z-auto dock:flex dock:h-auto dock:shrink-0 dock:shadow-object";

  return (
    <main className="ed-ground flex h-dvh flex-col overflow-hidden text-ed-text [--player:clamp(11.5rem,34vw,18rem)] short:grid short:grid-cols-[var(--player)_minmax(0,1fr)] short:grid-rows-[auto_minmax(0,1fr)_auto] short:[&>header]:col-span-2">
      <h1 className="sr-only">ห้องตัดต่อวิดีโอ</h1>
      <TopBar saved={saved} />
      {saved === null && (
        <div role="alert" className="fixed inset-x-4 top-20 z-50 mx-auto max-w-lg rounded-2xl bg-white px-4 py-3 text-sm text-ed-text shadow-lift">
          บันทึกร่างในเครื่องไม่ได้ กรุณาเพิ่มพื้นที่ว่างก่อนปิดหน้านี้
          <button className="ml-3 min-h-11 font-semibold underline" onClick={() => {
            const current = useEditor.getState().project;
            void saveProject(current, scope).then((ok) => { if (useEditor.getState().project === current) setSaved(ok ? true : null); });
          }}>ลองบันทึกอีกครั้ง</button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col dock:flex-row dock:gap-3 dock:px-3">
        {/* left: the tools, and the page of the library they open (a sheet on small screens) */}
        <div className="ed-card hidden w-21 shrink-0 overflow-clip dock:block xl:w-41">
          <ToolRail page={page} onPage={setPage} className="h-full xl:grid-cols-2" />
        </div>
        <section aria-label="คลัง" className={cx("ed-card flex-col overflow-clip dock:w-[250px] dock:xl:w-[320px]", docked, mobileSheet === "tools" ? cx(sheet, "h-[52dvh]") : "hidden")}>
          <SheetBar title={toolLabel(page)} onClose={() => setMobileSheet("none")} />
          <div className="min-h-0 min-w-0 flex-1">
            <SidePanel page={page} />
          </div>
        </section>

        {/* centre: the player, always on screen */}
        <section aria-label="จอภาพ" className="relative min-h-0 min-w-0 flex-1 overflow-clip dock:rounded-3xl dock:border-[1.5px] dock:border-white dock:bg-white/50">
          <Preview />
          <Gaps />
        </section>

        {/* right: settings of whatever is selected (a sheet on small screens) */}
        <section aria-label="ปรับแต่ง" className={cx("ed-card flex-col overflow-clip dock:w-[280px] dock:xl:w-[330px]", docked, mobileSheet === "inspector" ? cx(sheet, "h-[52dvh]") : "hidden")}>
          <SheetBar title={nSel ? `ปรับแต่ง (${nSel} ชิ้น)` : "รายละเอียดโปรเจกต์"} onClose={() => setMobileSheet("none")} />
          <div className="min-h-0 flex-1">
            <Inspector />
          </div>
        </section>
      </div>

      <div className="ed-card mx-2 h-[clamp(15rem,36dvh,20rem)] min-w-0 shrink-0 overflow-clip dock:mx-3 dock:my-3 dock:h-[clamp(15rem,35dvh,22rem)] low:h-[15rem] short:m-0 short:mr-2 short:h-auto">
        <Timeline />
      </div>

      {/* small screens: the same tools along the bottom */}
      <ToolDock
        page={mobileSheet === "tools" ? page : null}
        onPage={openPage}
        className="ed-card z-50 mx-2 mb-[calc(0.5rem+env(safe-area-inset-bottom))] mt-2 shrink-0 rounded-3xl short:col-span-2 short:my-1.5 dock:hidden"
      />

      <ExportDialog />
      <ShortcutsSheet />
      <Assistant />
    </main>
  );
}

function SheetBar({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-between py-1 pl-4 pr-1.5 dock:hidden">
      <span className="text-base font-semibold text-ed-text">{title}</span>
      <button type="button" aria-label={`ปิด${title}`} onClick={onClose} className="grid size-11 place-items-center rounded-full text-n-700 hover:bg-n-100 hover:text-ed-text">
        <X size={18} />
      </button>
    </div>
  );
}

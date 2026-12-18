"use client";

import { useEffect, useRef } from "react";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { useAssistant } from "@/lib/editor/assistant-store";
import { openColour } from "./actions";
import { cx } from "./ui";
import { press } from "@/components/ui/Button";

/** the pages of the library panel */
export type LibraryPage = "media" | "text" | "captions" | "audio" | "filters" | "size" | "stickers" | "effects" | "transitions" | "overlay" | "background" | "ai-image";

type Tool = { label: string; icon: DuoName } & ({ page: LibraryPage } | { run: () => void });

/** every tool of the editor, in the order of the rail. Most open a page of the library; two act at once */
const TOOLS: Tool[] = [
  { page: "media", label: "คลิป", icon: "scissors" },
  { page: "text", label: "ข้อความ", icon: "text" },
  { page: "captions", label: "ซับ", icon: "caption" },
  {
    label: "อัตโนมัติ",
    icon: "bolt",
    run: () => {
      const a = useAssistant.getState();
      if (a.hidden) a.show();
      a.setOpen(true);
    },
  },
  { page: "audio", label: "เสียง", icon: "music" },
  { page: "filters", label: "ฟิลเตอร์", icon: "filter" },
  { label: "แก้สี", icon: "sliders", run: openColour },
  { page: "size", label: "ขนาด", icon: "resize" },
  { page: "stickers", label: "สติกเกอร์", icon: "sticker" },
  { page: "effects", label: "เอฟเฟกต์", icon: "effects" },
  { page: "transitions", label: "ทรานสิชัน", icon: "transition" },
  { page: "overlay", label: "ซ้อนคลิป", icon: "overlay" },
  { page: "background", label: "พื้นหลัง", icon: "backdrop" },
  { page: "ai-image", label: "ภาพ AI", icon: "image" },
];

export const toolLabel = (page: LibraryPage) => TOOLS.find((t) => "page" in t && t.page === page)?.label ?? "";

const tile = (on: boolean) =>
  cx(
    "flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs",
    press,
    on ? "bg-ed-text font-medium text-white" : "text-ed-text hover:bg-n-100",
  );

/** the rail at the left of the desk: two columns, or one when the screen is narrow */
export function ToolRail({ page, onPage, className }: { page: LibraryPage; onPage: (p: LibraryPage) => void; className?: string }) {
  return (
    <div role="toolbar" aria-label="เครื่องมือ" aria-orientation="vertical" className={cx("no-scrollbar grid content-start gap-0.5 overflow-y-auto p-2", className)}>
      {TOOLS.map((t) => {
        const on = "page" in t && t.page === page;
        return (
          <button key={t.label} type="button" aria-pressed={"page" in t ? on : undefined} onClick={() => ("page" in t ? onPage(t.page) : t.run())} className={cx(tile(on), "min-h-14 w-full px-1 low:min-h-12")}>
            <Duo name={t.icon} size={24} invert={on} />
            <span className="whitespace-nowrap">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** the same tools along the bottom of a phone. The first one puts the sheet away: the timeline is what is under it */
export function ToolDock({ page, onPage, className }: { page: LibraryPage | null; onPage: (p: LibraryPage) => void; className?: string }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = row.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [page]);
  return (
    <nav ref={row} aria-label="เครื่องมือของห้องตัดต่อ" className={cx("no-scrollbar relative flex items-stretch gap-1 overflow-x-auto p-1.5", className)}>
      {TOOLS.map((t) => {
        const on = "page" in t && t.page === page;
        return (
          <button key={t.label} type="button" aria-pressed={"page" in t ? on : undefined} onClick={() => ("page" in t ? onPage(t.page) : t.run())} className={cx(tile(on), "h-14 min-w-17 px-2 short:h-11 short:flex-row short:gap-1.5")}>
            <Duo name={t.icon} size={24} invert={on} className="short:size-5" />
            <span className="whitespace-nowrap">{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

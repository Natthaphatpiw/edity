"use client";

import { useEffect } from "react";
import { useEditor } from "@/lib/editor/store";
import { projectDuration } from "@/lib/editor/ops";
import {
  addMarkerAtPlayhead,
  copySelection,
  cutSelection,
  deleteSelection,
  deleteSide,
  duplicateSelection,
  editorApi,
  jumpToCut,
  pasteClipboard,
  selectAll,
  splitSelectionAtPlayhead,
  stepFrames,
  stepTick,
  togglePlay,
  zoomTimeline,
} from "./actions";

export interface Shortcut {
  /** "mod" is ⌘ on a Mac and Ctrl elsewhere; the first entry is the one shown on buttons */
  keys: string[];
  label: string;
  group: "เล่นและเลื่อนดู" | "ตัดต่อ" | "เลือกและคัดลอก" | "ย้อนและทำซ้ำ" | "มุมมอง" | "โปรเจกต์";
  run: () => void;
  /** keeps firing while the key is held */
  repeat?: boolean;
}

const st = () => useEditor.getState();

/** one list drives both the key handler and the shortcuts sheet, so the sheet can never be out of date */
export const SHORTCUTS: Shortcut[] = [
  { keys: ["space"], label: "เล่น / หยุด", group: "เล่นและเลื่อนดู", run: togglePlay },
  { keys: ["left"], label: "ถอยหนึ่งเฟรม", group: "เล่นและเลื่อนดู", run: () => stepFrames(-1), repeat: true },
  { keys: ["right"], label: "ไปข้างหน้าหนึ่งเฟรม", group: "เล่นและเลื่อนดู", run: () => stepFrames(1), repeat: true },
  { keys: [","], label: "ถอยทีละขีดเล็กของไม้บรรทัด", group: "เล่นและเลื่อนดู", run: () => stepTick(-1), repeat: true },
  { keys: ["."], label: "ไปข้างหน้าทีละขีดเล็กของไม้บรรทัด", group: "เล่นและเลื่อนดู", run: () => stepTick(1), repeat: true },
  { keys: ["shift+left"], label: "ถอย 1 วินาที", group: "เล่นและเลื่อนดู", run: () => st().setTime(st().currentTime - 1), repeat: true },
  { keys: ["shift+right"], label: "ไปข้างหน้า 1 วินาที", group: "เล่นและเลื่อนดู", run: () => st().setTime(st().currentTime + 1), repeat: true },
  { keys: ["up"], label: "ไปรอยตัดก่อนหน้า", group: "เล่นและเลื่อนดู", run: () => jumpToCut(-1), repeat: true },
  { keys: ["down"], label: "ไปรอยตัดถัดไป", group: "เล่นและเลื่อนดู", run: () => jumpToCut(1), repeat: true },
  { keys: ["home"], label: "ไปต้นคลิป", group: "เล่นและเลื่อนดู", run: () => st().setTime(0) },
  { keys: ["end"], label: "ไปท้ายคลิป", group: "เล่นและเลื่อนดู", run: () => st().setTime(projectDuration(st().project)) },

  { keys: ["mod+b", "s"], label: "ตัดคลิปที่หัวอ่าน", group: "ตัดต่อ", run: splitSelectionAtPlayhead },
  { keys: ["q"], label: "ตัดทิ้งด้านซ้ายของหัวอ่าน", group: "ตัดต่อ", run: () => deleteSide("left") },
  { keys: ["w"], label: "ตัดทิ้งด้านขวาของหัวอ่าน", group: "ตัดต่อ", run: () => deleteSide("right") },
  { keys: ["delete", "backspace"], label: "ลบคลิปที่เลือก", group: "ตัดต่อ", run: deleteSelection },
  { keys: ["mod+d"], label: "ทำสำเนา", group: "ตัดต่อ", run: duplicateSelection },
  { keys: ["a"], label: "เครื่องมือเลือกและย้าย", group: "ตัดต่อ", run: () => st().setTool("select") },
  { keys: ["b"], label: "เครื่องมือใบมีด (คลิกเพื่อตัด)", group: "ตัดต่อ", run: () => st().setTool("blade") },
  { keys: ["m"], label: "ปักหมุดที่หัวอ่าน", group: "ตัดต่อ", run: addMarkerAtPlayhead },

  { keys: ["mod+a"], label: "เลือกทุกชิ้น", group: "เลือกและคัดลอก", run: selectAll },
  { keys: ["mod+c"], label: "คัดลอก", group: "เลือกและคัดลอก", run: copySelection },
  { keys: ["mod+x"], label: "ตัดไปวางที่อื่น", group: "เลือกและคัดลอก", run: cutSelection },
  { keys: ["mod+v"], label: "วางที่หัวอ่าน", group: "เลือกและคัดลอก", run: pasteClipboard },
  {
    keys: ["escape"],
    label: "เลิกเลือก / วางใบมีด",
    group: "เลือกและคัดลอก",
    run: () => (st().tool === "blade" ? st().setTool("select") : st().select([])),
  },

  { keys: ["mod+z"], label: "ย้อนกลับ", group: "ย้อนและทำซ้ำ", run: () => st().undo(), repeat: true },
  { keys: ["mod+shift+z", "mod+y"], label: "ทำซ้ำ", group: "ย้อนและทำซ้ำ", run: () => st().redo(), repeat: true },

  { keys: ["mod+="], label: "ซูมไทม์ไลน์เข้า", group: "มุมมอง", run: () => zoomTimeline(1.25), repeat: true },
  { keys: ["mod+-"], label: "ซูมไทม์ไลน์ออก", group: "มุมมอง", run: () => zoomTimeline(1 / 1.25), repeat: true },
  { keys: ["shift+z"], label: "ให้ทั้งคลิปพอดีจอ", group: "มุมมอง", run: () => editorApi.fitTimeline?.() },
  { keys: ["="], label: "ซูมจอพรีวิวเข้า", group: "มุมมอง", run: () => editorApi.zoomPreview?.(1.25), repeat: true },
  { keys: ["-"], label: "ซูมจอพรีวิวออก", group: "มุมมอง", run: () => editorApi.zoomPreview?.(1 / 1.25), repeat: true },
  { keys: ["0"], label: "จอพรีวิวพอดีจอ", group: "มุมมอง", run: () => editorApi.fitPreview?.() },
  { keys: ["n"], label: "เปิด / ปิดการดูดเข้าหาขอบคลิป", group: "มุมมอง", run: () => st().setSnapping(!st().snapping) },
  { keys: ["p"], label: "เปิด / ปิดแทร็กหลักชิดกันเอง", group: "มุมมอง", run: () => st().setMagnet(!st().magnet) },
  { keys: ["mod+shift+f"], label: "ดูตัวอย่างเต็มจอ", group: "มุมมอง", run: () => editorApi.toggleFullscreen?.() },

  { keys: ["mod+e"], label: "ส่งออกวิดีโอ", group: "โปรเจกต์", run: () => st().setExportOpen(true) },
  { keys: ["?"], label: "เปิดรายการคีย์ลัดนี้", group: "โปรเจกต์", run: () => st().setShortcutsOpen(true) },
];

const NAMED: Record<string, string> = {
  " ": "space",
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Delete: "delete",
  Backspace: "backspace",
  Escape: "escape",
  Home: "home",
  End: "end",
};

/**
 * The pressed combination, e.g. "mod+shift+z". Letters come from the physical key, so the
 * shortcuts still work while the keyboard is switched to Thai.
 */
function combo(e: KeyboardEvent) {
  let k: string;
  let shift = e.shiftKey;
  if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase();
  else if (e.code === "Equal" || e.code === "NumpadAdd") [k, shift] = ["=", false];
  else if (e.code === "Minus" || e.code === "NumpadSubtract") [k, shift] = ["-", false];
  else if (e.code === "Comma" || e.code === "Period") k = e.code === "Comma" ? "," : ".";
  else if (e.code === "Digit0" || e.code === "Numpad0") k = "0";
  else if (e.code === "Slash" || e.key === "?") [k, shift] = [e.shiftKey || e.key === "?" ? "?" : "/", false];
  else k = NAMED[e.key] ?? e.key.toLowerCase();
  return `${e.metaKey || e.ctrlKey ? "mod+" : ""}${e.altKey ? "alt+" : ""}${shift ? "shift+" : ""}${k}`;
}

const BY_COMBO = new Map(SHORTCUTS.flatMap((sc) => sc.keys.map((k) => [k, sc] as const)));

/** how a key reads on a button or in the sheet */
export const KEY_NAMES: Record<string, string> = {
  space: "Space",
  left: "←",
  right: "→",
  up: "↑",
  down: "↓",
  delete: "Delete",
  backspace: "Backspace",
  escape: "Esc",
  home: "Home",
  end: "End",
  shift: "Shift",
};

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // never while typing, and never under an open dialog (it handles its own keys)
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      const s = st();
      if (s.exportOpen || s.shortcutsOpen || e.defaultPrevented) return;
      const sc = BY_COMBO.get(combo(e));
      if (!sc || (e.repeat && !sc.repeat)) return;
      e.preventDefault();
      sc.run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

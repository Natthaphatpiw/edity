"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { KEY_NAMES, SHORTCUTS, type Shortcut } from "./shortcuts";
import { IconButton, Kbd, useMod } from "./ui";

const GROUPS: Shortcut["group"][] = ["เล่นและเลื่อนดู", "ตัดต่อ", "เลือกและคัดลอก", "ย้อนและทำซ้ำ", "มุมมอง", "โปรเจกต์"];

function Keys({ combo, mod }: { combo: string; mod: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {combo.split("+").map((k) => (
        <Kbd key={k}>{k === "mod" ? mod : (KEY_NAMES[k] ?? k.toUpperCase())}</Kbd>
      ))}
    </span>
  );
}

/** every keyboard shortcut of the editor, read from the same list the key handler uses */
export function ShortcutsSheet() {
  const open = useEditor((s) => s.shortcutsOpen);
  const mod = useMod();
  const closeRef = useRef<HTMLDivElement>(null);
  const close = () => useEditor.getState().setShortcutsOpen(false);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.querySelector("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && useEditor.getState().setShortcutsOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-n-900/40 p-4" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal aria-labelledby="shortcuts-title" className="flex max-h-[86dvh] w-full max-w-3xl flex-col rounded-2xl border border-ed-line bg-ed-panel text-ed-text shadow-lift">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ed-line px-5 py-3">
          <div>
            <h2 id="shortcuts-title" className="text-base font-semibold">
              คีย์ลัดในห้องตัดต่อ
            </h2>
            <p className="text-xs text-ed-muted">ใช้ได้ทั้งตอนคีย์บอร์ดเป็นภาษาไทยและอังกฤษ และจะไม่ทำงานตอนกำลังพิมพ์ในช่องข้อความ</p>
          </div>
          <div ref={closeRef}>
            <IconButton label="ปิด" keys="escape" onClick={close}>
              <X size={16} />
            </IconButton>
          </div>
        </div>
        <div className="ed-scroll grid min-h-0 gap-x-8 gap-y-5 overflow-y-auto px-5 py-4 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g}>
              <h3 className="mb-1.5 text-[13px] font-semibold">{g}</h3>
              <ul>
                {SHORTCUTS.filter((sc) => sc.group === g).map((sc) => (
                  <li key={sc.label} className="flex items-center justify-between gap-3 border-b border-ed-line py-1.5 text-[13px] last:border-b-0">
                    <span className="text-n-700">{sc.label}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {sc.keys.map((k, i) => (
                        <span key={k} className="inline-flex items-center gap-1.5">
                          {i > 0 && <span className="text-xs text-ed-muted">หรือ</span>}
                          <Keys combo={k} mod={mod} />
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

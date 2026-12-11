"use client";

/**
 * น้อง Edity's chat window. Not a dialog that takes the screen: the editor behind stays usable.
 * On a wide screen it floats and can be dragged by its title bar; on a phone it is a sheet
 * from the bottom. Three round buttons close it, fold it to its title bar, or enlarge it.
 */
import { useCallback, useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { Maximize2, Minimize2, Minus, X } from "lucide-react";
import { AIChat } from "../AIChat";
import { Mascot } from "@/components/mascot/Mascot";
import { useAIChat } from "@/lib/ai/chat-store";
import { useAssistant, type Point } from "@/lib/editor/assistant-store";
import { cn } from "@/lib/util/format";
import { clampWindow, dock } from "./zone";

// a fingertip gets a larger target than a mouse pointer
const dot = "group/dot grid h-6 w-6 place-items-center rounded-full outline-none max-sm:h-10 max-sm:w-10 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10";
const bead = "grid h-[15px] w-[15px] place-items-center rounded-full text-ink/0 transition-colors group-hover/dot:text-ink/75 group-focus-visible/dot:text-ink/75 group-focus-visible/dot:ring-2 group-focus-visible/dot:ring-ink group-focus-visible/dot:ring-offset-1";

export function ChatWindow({ petRef }: { petRef: RefObject<HTMLButtonElement | null> }) {
  const open = useAssistant((s) => s.open);
  const minimized = useAssistant((s) => s.minimized);
  const big = useAssistant((s) => s.big);
  const win = useAssistant((s) => s.win);
  const busy = useAIChat((s) => s.busy);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  /** put the window at a point, kept on screen */
  const moveTo = useCallback((p: Point) => {
    const el = box.current;
    if (!el) return p;
    const r = el.getBoundingClientRect();
    const c = clampWindow(p, r.width, r.height, dock(el)?.getBoundingClientRect().height ?? 0);
    el.style.setProperty("--x", `${Math.round(c.x)}px`);
    el.style.setProperty("--y", `${Math.round(c.y)}px`);
    return c;
  }, []);

  // where the creator left it, else the right-hand side under the top bar; re-checked when the page or the window changes size
  useEffect(() => {
    if (!open) return;
    const settle = () => {
      const el = box.current;
      if (!el) return;
      // the editor's bottom bar, where there is one, stays clear
      el.style.setProperty("--dock", `${Math.round(dock(el)?.getBoundingClientRect().height ?? 0)}px`);
      const r = el.getBoundingClientRect();
      moveTo(win ?? { x: window.innerWidth - r.width - 20, y: 60 });
    };
    settle();
    window.addEventListener("resize", settle);
    return () => window.removeEventListener("resize", settle);
  }, [open, win, big, minimized, moveTo]);

  // on a phone the chat is one of the sheets: choosing another from the editor's bottom bar puts this one away
  useEffect(() => {
    if (!open) return;
    const bar = dock(box.current);
    if (!bar) return;
    const leave = () => {
      if (window.innerWidth < 640) useAssistant.getState().setOpen(false);
    };
    bar.addEventListener("click", leave);
    return () => bar.removeEventListener("click", leave);
  }, [open]);

  // typing can start straight away
  useEffect(() => {
    if (open && !minimized) input.current?.focus({ preventScroll: true });
  }, [open, minimized]);

  const close = () => {
    const inside = !!box.current?.contains(document.activeElement);
    useAssistant.getState().setOpen(false);
    // back to where the creator came from
    if (inside) petRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    close();
  };

  /* ---------- dragging by the title bar ---------- */
  const grab = useRef<{ px: number; py: number; x: number; y: number; at: Point } | null>(null);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button") || window.innerWidth < 640) return;
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, at: { x: r.left, y: r.top } };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = grab.current;
    if (g) g.at = moveTo({ x: g.x + e.clientX - g.px, y: g.y + e.clientY - g.py });
  };
  const drop = (e: PointerEvent<HTMLDivElement>) => {
    const g = grab.current;
    grab.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (g && (g.at.x !== g.x || g.at.y !== g.y)) useAssistant.getState().setWin(g.at);
  };

  return (
    <div
      ref={box}
      role="dialog"
      aria-label="แชตกับน้อง Edity"
      hidden={!open}
      // a click on the conversation itself keeps focus in the window, so Esc still closes it
      tabIndex={-1}
      onKeyDown={onKeyDown}
      style={
        {
          "--w": big ? "min(560px, calc(100vw - 16px))" : "min(384px, calc(100vw - 16px))",
          // never taller than the room under the top bar, so opening it large does not cover the export button
          "--h": `min(${big ? 760 : 590}px, calc(100dvh - 72px - var(--dock, 0px)))`,
        } as CSSProperties
      }
      className={cn(
        "fixed z-[46] flex-col overflow-hidden border border-line bg-white shadow-lift outline-none",
        open ? "flex" : "hidden",
        // phone: a sheet from the bottom, above the editor's own bar
        "max-sm:inset-x-0 max-sm:bottom-14 max-sm:rounded-t-[26px] max-sm:border-x-0 max-sm:border-b-0",
        minimized ? "max-sm:h-auto" : big ? "max-sm:h-[calc(100dvh-7.5rem)]" : "max-sm:h-[66dvh]",
        // wider: a floating window
        "sm:left-[var(--x,auto)] sm:top-[var(--y,60px)] sm:w-[var(--w)] sm:rounded-[26px]",
        minimized ? "sm:h-auto" : "sm:h-[var(--h)]",
        "transition-[opacity,transform] duration-200 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none",
      )}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={drop}
        onPointerCancel={drop}
        className={cn("flex shrink-0 touch-none select-none items-center gap-2.5 bg-gradient-to-b from-sky-tint/70 to-white py-2.5 pl-3 pr-4 sm:cursor-grab sm:active:cursor-grabbing", !minimized && "border-b border-line-2")}
      >
        <div className="flex shrink-0 items-center rounded-full bg-n-100 px-1.5 max-sm:px-0.5">
          <button type="button" onClick={close} aria-label="ปิดแชต" title="ปิด (Esc)" className={dot}>
            <span className={cn(bead, "bg-[#F4A3A0]")}>
              <X size={10} strokeWidth={3} />
            </span>
          </button>
          <button type="button" onClick={() => useAssistant.getState().setMinimized(!minimized)} aria-label={minimized ? "กางแชตออก" : "พับแชตเก็บ"} title={minimized ? "กางออก" : "พับเก็บ"} className={dot}>
            <span className={cn(bead, "bg-[#F6D48C]")}>
              <Minus size={10} strokeWidth={3} />
            </span>
          </button>
          <button type="button" onClick={() => useAssistant.getState().setBig(!big)} aria-label={big ? "ย่อหน้าต่างแชต" : "ขยายหน้าต่างแชต"} title={big ? "ย่อ" : "ขยาย"} className={dot}>
            <span className={cn(bead, "bg-[#9FDD95]")}>{big ? <Minimize2 size={9} strokeWidth={3} /> : <Maximize2 size={9} strokeWidth={3} />}</span>
          </button>
        </div>
        <Mascot size={34} action={busy ? "think" : "idle"} paused={!open || !busy} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight text-ink">น้อง Edity</p>
          <p className="truncate text-[12px] leading-snug text-ink-2">ผู้ช่วย AI · {busy ? "กำลังทำตามที่ขอ" : "พิมพ์สั่งตัดต่อได้เลย"}</p>
        </div>
      </div>
      <div className={cn("min-h-0 flex-1", minimized && "hidden")}>
        <AIChat inputRef={input} />
      </div>
    </div>
  );
}

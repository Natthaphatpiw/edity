"use client";

/**
 * น้อง Edity in the editor: strolls a short way around where the creator left it, can be
 * dragged anywhere between the top bar and the timeline, says a tip now and then, and opens
 * the chat when clicked. It stands still whenever something more important is moving.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { X } from "lucide-react";
import { Mascot, type MascotAction } from "@/components/mascot/Mascot";
import { useClock, useReducedMotion } from "@/components/mascot/motion";
import { useAIChat } from "@/lib/ai/chat-store";
import { useAssistant, type Point } from "@/lib/editor/assistant-store";
import { useEditor } from "@/lib/editor/store";
import { cn } from "@/lib/util/format";
import { useSheetOpen } from "./sheets";
import { CALM_MS, FIRST_TIP_AFTER_MS, TIP_GAP_MS, TIP_STAYS_MS, nextTip } from "./tips";
import { clamp, home, roam, zone } from "./zone";

const SIZE = 68;
const BOX = { w: SIZE + 12, h: Math.round((SIZE * 508) / 520) + 10 };
/** how far from its spot it wanders, and how fast (px, px per second) */
const STRETCH = 64;
const SPEED = 24;
const DRAG_AFTER = 5;
/** the tip bubble's width, and how close to the top bar the helper may be before the bubble opens below it instead */
const BUBBLE = 248;
const BUBBLE_BELOW = 190;
const SESSION_STOP = "edity.assistant.tips.stop";

const typing = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
};

export function Pet({ buttonRef }: { buttonRef: RefObject<HTMLButtonElement | null> }) {
  const saved = useAssistant((s) => s.pos);
  const open = useAssistant((s) => s.open);
  const tipsOff = useAssistant((s) => s.tipsOff);
  const playing = useEditor((s) => s.playing);
  const exporting = useEditor((s) => s.exportOpen);
  const busy = useAIChat((s) => s.busy);
  const reduced = useReducedMotion();

  const wrap = useRef<HTMLDivElement>(null);
  const pos = useRef<Point>({ x: 0, y: 0 });
  const spot = useRef<Point>({ x: 0, y: 0 });
  const walk = useRef<{ to: number | null; next: number }>({ to: null, next: 3 });
  const held = useRef(false);
  const [placed, setPlaced] = useState(false);
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<1 | -1>(-1);
  const [dragging, setDragging] = useState(false);
  const [tip, setTip] = useState<{ id: string; text: string; right: boolean; left: number; below: boolean } | null>(null);
  // on a narrow screen the library and the inspector open as sheets over where it stands: it steps out until they close
  const covered = useSheetOpen(wrap);

  const place = useCallback((p: Point) => {
    pos.current = p;
    if (wrap.current) wrap.current.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
  }, []);

  // stand where the creator left it (or in its usual corner), and stay inside the page when it changes size
  useEffect(() => {
    const settle = () => {
      const el = wrap.current;
      const p = saved ? clamp(saved, zone(el, BOX.w, BOX.h)) : home(el, BOX.w, BOX.h, STRETCH);
      spot.current = p;
      walk.current.to = null;
      place(p);
      setPlaced(true);
    };
    // the editor lays itself out after its project loads; measure once it has
    const first = requestAnimationFrame(settle);
    const again = setTimeout(settle, 600);
    window.addEventListener("resize", settle);
    return () => {
      cancelAnimationFrame(first);
      clearTimeout(again);
      window.removeEventListener("resize", settle);
    };
  }, [saved, place]);

  // a press anywhere means the creator may be dragging something: hold still until it is released
  useEffect(() => {
    const down = () => (held.current = true);
    const up = () => (held.current = false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("dragend", up, true);
    window.addEventListener("blur", up);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("dragend", up, true);
      window.removeEventListener("blur", up);
    };
  }, []);

  const still = reduced || dragging || playing || exporting || open || covered || !!tip || !placed;
  const stillRef = useRef(still);
  useEffect(() => {
    stillRef.current = still;
  });
  useClock((t, dt) => {
    const w = walk.current;
    if (stillRef.current || held.current) {
      if (w.to !== null) {
        w.to = null;
        setWalking(false);
      }
      w.next = Math.max(w.next, t + 2.5);
      return;
    }
    if (w.to === null) {
      if (t < w.next) return;
      const b = zone(wrap.current, BOX.w, BOX.h);
      const reach = roam(wrap.current, STRETCH, BOX.w);
      const lo = Math.max(b.left, spot.current.x - reach);
      const hi = Math.min(b.right, spot.current.x + reach);
      const to = lo + Math.random() * (hi - lo);
      if (Math.abs(to - pos.current.x) < 22) {
        w.next = t + 1.5;
        return;
      }
      w.to = to;
      setFacing(to > pos.current.x ? 1 : -1);
      setWalking(true);
      return;
    }
    const dir = w.to > pos.current.x ? 1 : -1;
    const x = pos.current.x + dir * SPEED * dt;
    if ((w.to - x) * dir <= 0) {
      place({ x: w.to, y: pos.current.y });
      w.to = null;
      w.next = t + 4 + Math.random() * 6;
      setWalking(false);
    } else place({ x, y: pos.current.y });
  }, !reduced);

  /* ---------- dragging, clicking, keys ---------- */
  const grab = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { px: e.clientX, py: e.clientY, x: pos.current.x, y: pos.current.y, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const g = grab.current;
    if (!g) return;
    const dx = e.clientX - g.px;
    const dy = e.clientY - g.py;
    if (!g.moved && Math.hypot(dx, dy) < DRAG_AFTER) return;
    if (!g.moved) {
      g.moved = true;
      setDragging(true);
      setTip(null);
    }
    place(clamp({ x: g.x + dx, y: g.y + dy }, zone(wrap.current, BOX.w, BOX.h)));
  };
  const drop = (e: PointerEvent<HTMLButtonElement>) => {
    const g = grab.current;
    grab.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!g?.moved) return;
    skipClick.current = true;
    setDragging(false);
    spot.current = pos.current;
    useAssistant.getState().setPos(pos.current);
  };
  const onClick = () => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    setTip(null);
    useAssistant.getState().setOpen(!useAssistant.getState().open);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 48 : 16;
    const by: Record<string, Point> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } };
    const d = by[e.key];
    if (d) {
      e.preventDefault();
      e.stopPropagation();
      const p = clamp({ x: pos.current.x + d.x, y: pos.current.y + d.y }, zone(wrap.current, BOX.w, BOX.h));
      place(p);
      spot.current = p;
      useAssistant.getState().setPos(p);
    } else if (e.key === " " || e.key === "Enter") e.stopPropagation(); // the button's own click opens the chat; the editor must not also play
  };

  /* ---------- tips ---------- */
  const said = useRef(new Set<string>());
  const closedInARow = useRef(0);
  const seen = useRef({ startedAt: 0, lastInput: 0, nextTipAt: 0, exportSeen: false, hadClips: null as boolean | null, gotFirst: false });
  useEffect(() => {
    const s = seen.current;
    s.startedAt = Date.now();
    s.lastInput = Date.now();
    s.nextTipAt = Date.now() + FIRST_TIP_AFTER_MS;
    const touch = () => (s.lastInput = Date.now());
    window.addEventListener("pointermove", touch, true);
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    window.addEventListener("wheel", touch, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointermove", touch, true);
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
      window.removeEventListener("wheel", touch, true);
    };
  }, []);
  useEffect(() => {
    if (exporting) seen.current.exportSeen = true;
  }, [exporting]);

  const quiet = tipsOff || open || dragging || covered || !placed;
  useEffect(() => {
    if (quiet) return;
    const check = setInterval(() => {
      const s = seen.current;
      const ed = useEditor.getState();
      const clips = ed.project.clips.length;
      if (s.hadClips === false && clips > 0) s.gotFirst = true;
      s.hadClips = clips > 0;
      let stopped = false;
      try {
        stopped = sessionStorage.getItem(SESSION_STOP) === "1";
      } catch {
        /* no storage: the count in memory still applies */
      }
      const now = Date.now();
      if (stopped || closedInARow.current >= 2 || now < s.nextTipAt || now - s.lastInput < CALM_MS) return;
      if (document.hidden || ed.playing || ed.exportOpen || typing() || useAIChat.getState().busy || held.current) return;
      const sel = ed.selection.length === 1 ? ed.project.clips.find((c) => c.id === ed.selection[0]) : undefined;
      const t = nextTip({ clips, justGotFirstClip: s.gotFirst, textSelected: sel?.type === "text", exportSeen: s.exportSeen, seconds: (now - s.startedAt) / 1000 }, said.current);
      if (!t) return;
      if (t.id === "first-clip") s.gotFirst = false;
      said.current.add(t.id);
      s.nextTipAt = now + TIP_GAP_MS + Math.random() * 60_000;
      // the bubble opens toward the middle of the page, whole on screen, and under the helper when the top bar is close
      const right = pos.current.x + BOX.w / 2 > window.innerWidth / 2;
      const want = pos.current.x + (right ? BOX.w - BUBBLE : 0);
      const left = Math.min(Math.max(8, want), Math.max(8, window.innerWidth - BUBBLE - 8)) - pos.current.x;
      setTip({ id: t.id, text: t.text, right, left, below: pos.current.y < BUBBLE_BELOW });
    }, 2000);
    return () => clearInterval(check);
  }, [quiet]);

  // a tip nobody closed leaves by itself, and does not count as closed
  useEffect(() => {
    if (!tip) return;
    const t = setTimeout(() => {
      closedInARow.current = 0;
      setTip(null);
    }, TIP_STAYS_MS);
    return () => clearTimeout(t);
  }, [tip]);
  // nothing is said over a playing video
  const tipShown = tip && !playing && !exporting && !open && !covered ? tip : null;

  const closeTip = () => {
    closedInARow.current += 1;
    if (closedInARow.current >= 2) {
      try {
        sessionStorage.setItem(SESSION_STOP, "1");
      } catch {
        /* the count in memory is enough */
      }
    }
    setTip(null);
  };

  const action: MascotAction = busy ? "think" : walking ? "walk" : "idle";

  return (
    <div
      ref={wrap}
      className={cn("group fixed left-0 top-0 z-[45] will-change-transform short:hidden", (!placed || covered) && "invisible", exporting && "pointer-events-none")}
      style={{ width: BOX.w, height: BOX.h } as CSSProperties}
    >
      {tipShown && (
        <div
          role="status"
          style={{ left: tipShown.left, width: BUBBLE }}
          className={cn(
            "absolute rounded-2xl border border-line bg-white py-2.5 pl-3.5 pr-10 text-sm leading-[1.6] text-ink shadow-lift",
            "transition-[opacity,transform] duration-300 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none",
            tipShown.below ? "top-full mt-2" : "bottom-full mb-2",
            tipShown.below ? (tipShown.right ? "rounded-tr-md" : "rounded-tl-md") : tipShown.right ? "rounded-br-md" : "rounded-bl-md",
          )}
        >
          {tipShown.text}
          <button type="button" onClick={closeTip} aria-label="ปิดเกร็ดนี้" className="absolute right-0 top-0 grid h-10 w-10 place-items-center rounded-full text-ink-2 hover:bg-n-100 hover:text-ink">
            <X size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              useAssistant.getState().setTipsOff(true);
              setTip(null);
            }}
            className="-mb-1.5 mt-0.5 flex min-h-8 items-center text-xs text-ink-2 underline underline-offset-2 hover:text-ink pointer-coarse:min-h-11"
          >
            ไม่ต้องแสดงเกร็ดอีก
          </button>
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        aria-label="น้อง Edity ผู้ช่วยตัดต่อ กดเพื่อเปิดแชต ลากหรือกดปุ่มลูกศรเพื่อย้าย"
        aria-expanded={open}
        title="คลิกเพื่อคุยกับน้อง Edity ลากเพื่อย้าย"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={drop}
        onPointerCancel={drop}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className={cn(
          "grid h-full w-full touch-none select-none place-items-end justify-center rounded-2xl outline-none",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
          dragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <span className={cn("block origin-bottom transition-transform duration-200 ease-out motion-reduce:transition-none", dragging ? "-translate-y-1 scale-105" : "group-hover:-translate-y-0.5")}>
          <Mascot size={SIZE} action={action} facing={facing} paused={playing || exporting} className="[filter:drop-shadow(var(--sh-pet))]" />
        </span>
      </button>

      <button
        type="button"
        onClick={() => useAssistant.getState().hide()}
        aria-label="เก็บน้อง Edity ไว้ก่อน เรียกกลับได้จากแถบด้านบน"
        title="เก็บไว้ก่อน เรียกกลับได้จากแถบด้านบน"
        className={cn(
          "group/away absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full transition-opacity duration-150",
          // a fingertip needs more room than the circle that is drawn
          "max-sm:-right-3.5 max-sm:-top-3.5 pointer-coarse:h-11 pointer-coarse:w-11",
          "[@media(pointer:coarse)]:-right-3.5 [@media(pointer:coarse)]:-top-3.5 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10",
          "opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100",
          dragging && "!opacity-0",
        )}
      >
        <span className="grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-ink-2 shadow-note group-hover/away:text-ink">
          <X size={14} />
        </span>
      </button>
    </div>
  );
}

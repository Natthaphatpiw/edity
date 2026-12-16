"use client";

/** the script in large letters over the whole screen, moving by itself while the creator films */
import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/util/format";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function Teleprompter({ text, onClose }: { text: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  // letters a second, near how fast a Thai review is spoken
  const [speed, setSpeed] = useState(5);
  const [size, setSize] = useState(36);
  const [mirror, setMirror] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  // the phone must not go dark in the middle of a take
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let live = true;
    navigator.wakeLock?.request("screen").then(
      (l) => (live ? (lock = l) : void l.release()),
      () => undefined,
    );
    return () => {
      live = false;
      void lock?.release().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!running || count > 0) return;
    let raf = 0;
    let last = performance.now();
    // browsers round scrollTop: the exact place is kept here
    let at = box.current?.scrollTop ?? 0;
    const step = (now: number) => {
      const el = box.current;
      if (el) {
        // moved by hand: go on from there
        if (Math.abs(el.scrollTop - at) > 2) at = el.scrollTop;
        at += ((now - last) / 1000) * speed * size * 0.16;
        last = now;
        el.scrollTop = at;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return setRunning(false);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [running, count, speed, size]);

  useEffect(() => {
    if (count <= 0) return;
    const t = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(t);
  }, [count]);

  const toggle = useCallback(() => {
    setRunning((r) => {
      setCount(r ? 0 : 3);
      return !r;
    });
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label="บทพูด"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== " " || (e.target as HTMLElement).closest("button")) return;
        e.preventDefault();
        toggle();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none flex-col bg-n-900 p-0 text-white open:flex"
    >
      <div ref={box} onClick={toggle} className={cn("min-h-0 flex-1 cursor-pointer overflow-y-auto", mirror && "-scale-x-100")}>
        <p style={{ fontSize: size }} className="mx-auto w-full max-w-[860px] whitespace-pre-wrap px-6 pb-[70dvh] pt-[28dvh] text-center font-semibold leading-[1.6]">
          {text}
        </p>
      </div>
      {count > 0 && <p className="tnum pointer-events-none absolute inset-0 grid place-items-center bg-black/55 text-[7rem] font-semibold">{count}</p>}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-white/15 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-sm">
        <button type="button" onClick={toggle} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 font-semibold text-ink">
          {running ? <Pause size={17} /> : <Play size={17} />} {running ? "หยุด" : "เริ่ม"}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setCount(0);
            box.current?.scrollTo({ top: 0 });
          }}
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={16} /> ต้นบท
        </button>
        <Step label="ความเร็ว" less={() => setSpeed((v) => clamp(v - 1, 1, 14))} more={() => setSpeed((v) => clamp(v + 1, 1, 14))} value={speed} />
        <Step label="ตัวหนังสือ" less={() => setSize((v) => clamp(v - 4, 20, 80))} more={() => setSize((v) => clamp(v + 4, 20, 80))} value={size} />
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} className="size-4 accent-white" /> กลับด้านสำหรับกระจก
        </label>
        <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-white/80 transition-colors hover:bg-white/10 hover:text-white">
          <X size={17} /> ปิด
        </button>
      </div>
    </dialog>
  );
}

function Step({ label, value, less, more }: { label: string; value: number; less: () => void; more: () => void }) {
  return (
    <span className="inline-flex items-center gap-1" role="group" aria-label={label}>
      <span className="mr-1 text-white/70">{label}</span>
      <button type="button" onClick={less} aria-label={`ลด${label}`} className="grid size-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20">
        <Minus size={16} />
      </button>
      <span className="tnum w-6 text-center">{value}</span>
      <button type="button" onClick={more} aria-label={`เพิ่ม${label}`} className="grid size-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20">
        <Plus size={16} />
      </button>
    </span>
  );
}

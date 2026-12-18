"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/util/format";

/**
 * The pictures of a post, laid out the way people know from a feed: one in full, two side by side,
 * one large with two small, or two by two. Pressing one opens it over the whole screen.
 */
export function Photos({ urls, of, className }: { urls: string[]; of: string; className?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!urls.length) return null;
  const n = urls.length;
  return (
    <>
      <div className={cn("grid gap-1 overflow-hidden rounded-2xl", n > 1 && "grid-cols-2", n === 3 && "aspect-[4/3] grid-rows-2", className)}>
        {urls.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`เปิดรูปที่ ${i + 1} จาก ${n} ของ ${of}`}
            className={cn("relative min-h-0 overflow-hidden bg-n-100 -outline-offset-4", n === 1 ? "min-h-48" : n === 3 ? i === 0 && "row-span-2" : "aspect-square")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded by the poster, already small, served by the API */}
            <img src={url} alt="" loading="lazy" decoding="async" className={cn("w-full object-cover", n === 1 ? "max-h-[34rem]" : "h-full")} />
          </button>
        ))}
      </div>
      {open !== null && <Viewer urls={urls} of={of} at={open} go={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

function Viewer({ urls, of, at, go, onClose }: { urls: string[]; of: string; at: number; go: (i: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const down = useRef<number | null>(null);
  const n = urls.length;
  const step = (d: 1 | -1) => n > 1 && go((at + d + n) % n);
  useEffect(() => {
    const d = ref.current;
    const from = document.activeElement as HTMLElement | null;
    if (d && !d.open) d.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      d?.close();
      from?.focus({ preventScroll: true });
    };
  }, []);
  const round = "grid size-12 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25";
  return (
    <dialog
      ref={ref}
      aria-label={`รูปของ ${of}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink p-0 text-white backdrop:bg-ink"
    >
      <div
        className="grid h-full touch-pan-y place-items-center px-2 py-18"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        onPointerDown={(e) => (down.current = e.clientX)}
        onPointerUp={(e) => {
          const dx = e.clientX - (down.current ?? e.clientX);
          down.current = null;
          if (Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
        <img key={at} src={urls[at]} alt={`รูปที่ ${at + 1} ของ ${of}`} draggable={false} className="pointer-events-none max-h-full min-h-0 max-w-full select-none object-contain" />
      </div>
      <button type="button" autoFocus onClick={onClose} aria-label="ปิดรูป" className={cn(round, "absolute right-4 top-[max(1rem,env(safe-area-inset-top))]")}>
        <X size={20} />
      </button>
      {n > 1 && (
        <div className="absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-4">
          <button type="button" onClick={() => step(-1)} aria-label="รูปก่อนหน้า" className={round}>
            <ChevronLeft size={22} />
          </button>
          <span role="status" className="tnum min-w-16 text-center text-sm">
            {at + 1} จาก {n}
          </span>
          <button type="button" onClick={() => step(1)} aria-label="รูปถัดไป" className={round}>
            <ChevronRight size={22} />
          </button>
        </div>
      )}
    </dialog>
  );
}

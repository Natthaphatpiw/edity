"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, ShieldCheck } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { ASPECT_SIZES, type Clip, type Transform } from "@/lib/editor/types";
import { projectDuration } from "@/lib/editor/ops";
import { renderFrame, type LayoutBox } from "@/lib/editor/render";
import { PreviewMedia } from "@/lib/editor/playback";
import { FONT_FAMILIES, ensureVideoFonts } from "./fonts-client";
import { IconButton, fmtTime } from "./ui";

type Drag =
  | { mode: "move"; id: string; px: number; py: number; start: Transform }
  | { mode: "scale"; id: string; cx: number; cy: number; d0: number; start: Transform };

function hasTransform(c: Clip): c is Clip & { transform: Transform } {
  return "transform" in c;
}

export function Preview() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scratchRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PreviewMedia | null>(null);
  const layoutRef = useRef<LayoutBox[]>([]);
  const dragRef = useRef<Drag | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [selBox, setSelBox] = useState<LayoutBox | null>(null);
  const [safe, setSafe] = useState(false);

  const aspect = useEditor((s) => s.project.aspectRatio);
  const playing = useEditor((s) => s.playing);
  const setPlaying = useEditor((s) => s.setPlaying);
  const size = ASPECT_SIZES[aspect];

  // fit canvas into container
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const pad = el.clientWidth < 500 ? 12 : 24;
      const W = Math.max(40, el.clientWidth - pad),
        H = Math.max(40, el.clientHeight - pad);
      const s = Math.min(W / size.w, H / size.h);
      setBox({ w: Math.max(10, Math.floor(size.w * s)), h: Math.max(10, Math.floor(size.h * s)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [size.w, size.h]);

  // render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || box.w === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.min(size.w, Math.round(box.w * dpr));
    const ch = Math.round((cw * size.h) / size.w);
    canvas.width = cw;
    canvas.height = ch;
    scratchRef.current ??= document.createElement("canvas");
    scratchRef.current.width = cw;
    scratchRef.current.height = ch;
    const ctx = canvas.getContext("2d")!;
    engineRef.current ??= new PreviewMedia();
    const engine = engineRef.current;

    let raf = 0;
    let clockStart = 0;
    let clockT = 0;
    let lastSet = -1;
    let wasPlaying = false;
    void ensureVideoFonts();

    const tick = (now: number) => {
      const st = useEditor.getState();
      let t = st.currentTime;
      const dur = projectDuration(st.project);
      if (st.playing) {
        if (!wasPlaying || Math.abs(t - lastSet) > 1e-6) {
          clockStart = now;
          clockT = t;
        }
        t = clockT + (now - clockStart) / 1000;
        if (t >= dur) {
          t = dur;
          st.setPlaying(false);
        }
        lastSet = t;
        useEditor.setState({ currentTime: t });
      }
      wasPlaying = st.playing;
      engine.sync(st.project, t, st.playing && t < dur);
      const layout: LayoutBox[] = [];
      renderFrame(ctx, st.project, Math.min(t, Math.max(0, dur - 1e-3)), {
        width: cw,
        height: ch,
        fonts: FONT_FAMILIES,
        scratch: scratchRef.current!,
        layout,
        sources: {
          video: (c) => engine.videoFrame(c),
          image: (id) => engine.image(st.project, id),
        },
      });
      layoutRef.current = layout;
      const sel = st.selection.length === 1 ? layout.find((b) => b.clipId === st.selection[0]) ?? null : null;
      setSelBox((prev) =>
        prev?.clipId === sel?.clipId && prev?.cx === sel?.cx && prev?.cy === sel?.cy && prev?.w === sel?.w && prev?.h === sel?.h && prev?.rotation === sel?.rotation
          ? prev
          : sel,
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [box.w, box.h, size.w, size.h]);

  useEffect(() => {
    if (!playing) engineRef.current?.pauseAll();
  }, [playing]);
  useEffect(() => () => engineRef.current?.dispose(), []);

  const scale = () => {
    const c = canvasRef.current!;
    return c.width / c.clientWidth;
  };

  const hit = (x: number, y: number) => {
    const boxes = layoutRef.current;
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      const r = (-b.rotation * Math.PI) / 180;
      const dx = x - b.cx,
        dy = y - b.cy;
      const lx = dx * Math.cos(r) - dy * Math.sin(r);
      const ly = dx * Math.sin(r) + dy * Math.cos(r);
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b;
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const k = scale();
    const x = (e.clientX - rect.left) * k,
      y = (e.clientY - rect.top) * k;
    const st = useEditor.getState();
    const isHandle = (e.target as HTMLElement).dataset.handle === "scale";
    const b = isHandle && selBox ? selBox : hit(x, y);
    if (!b) {
      st.select([]);
      return;
    }
    const clip = st.project.clips.find((c) => c.id === b.clipId);
    if (!clip || !hasTransform(clip)) return;
    const track = st.project.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    if (!st.selection.includes(clip.id)) st.select([clip.id]);
    st.beginGesture();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = isHandle
      ? { mode: "scale", id: clip.id, cx: b.cx, cy: b.cy, d0: Math.hypot(x - b.cx, y - b.cy) || 1, start: { ...clip.transform } }
      : { mode: "move", id: clip.id, px: x, py: y, start: { ...clip.transform } };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    const k = scale();
    const x = (e.clientX - rect.left) * k,
      y = (e.clientY - rect.top) * k;
    useEditor.getState().live((p) => ({
      ...p,
      clips: p.clips.map((cl) => {
        if (cl.id !== d.id || !hasTransform(cl)) return cl;
        if (d.mode === "move") {
          let nx = d.start.x + (x - d.px) / c.width;
          let ny = d.start.y + (y - d.py) / c.height;
          // snap to centre lines
          if (Math.abs(nx - 0.5) < 0.012) nx = 0.5;
          if (Math.abs(ny - 0.5) < 0.012) ny = 0.5;
          return { ...cl, transform: { ...cl.transform, x: nx, y: ny } } as Clip;
        }
        const s = Math.max(0.1, Math.min(6, d.start.scale * (Math.hypot(x - d.cx, y - d.cy) / d.d0)));
        return { ...cl, transform: { ...cl.transform, scale: s } } as Clip;
      }),
    }));
  };

  const onPointerUp = () => {
    if (dragRef.current) useEditor.getState().endGesture();
    dragRef.current = null;
  };

  // canvas px per CSS px (same formula as the sizing effect)
  const k = box.w ? Math.min(size.w, Math.round(box.w * Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1))) / box.w : 1;
  const showSafe = safe && aspect === "9:16";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={wrapRef} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden">
        <div className="relative" style={{ width: box.w, height: box.h }}>
          <canvas ref={canvasRef} className="block h-full w-full rounded-md bg-black shadow-2xl" />
          <div
            className="absolute inset-0 cursor-default touch-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {selBox && (
              <div
                className="pointer-events-none absolute border-2 border-ed-select"
                style={{
                  left: selBox.cx / k - selBox.w / k / 2,
                  top: selBox.cy / k - selBox.h / k / 2,
                  width: selBox.w / k,
                  height: selBox.h / k,
                  transform: `rotate(${selBox.rotation}deg)`,
                }}
              >
                <div
                  data-handle="scale"
                  className="pointer-events-auto absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize rounded-full border-2 border-ed-select bg-white shadow lg:-bottom-2 lg:-right-2 lg:h-4 lg:w-4"
                />
              </div>
            )}
            {showSafe && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-x-0 top-0 border-b border-dashed border-rose-400/80 bg-rose-500/10" style={{ height: "6.5%" }} />
                <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-rose-400/80 bg-rose-500/10" style={{ height: "16%" }} />
                <div
                  className="absolute right-0 border-l border-dashed border-rose-400/80 bg-rose-500/10"
                  style={{ top: "38%", bottom: "16%", width: "13%" }}
                />
                <span className="absolute left-2 top-[7%] rounded bg-rose-500/80 px-1.5 text-[10px] text-white">เซฟโซน TikTok</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <PlayerBar playing={playing} setPlaying={setPlaying} safe={safe} setSafe={setSafe} />
    </div>
  );
}

function PlayerBar({
  playing,
  setPlaying,
  safe,
  setSafe,
}: {
  playing: boolean;
  setPlaying: (v: boolean) => void;
  safe: boolean;
  setSafe: (v: boolean) => void;
}) {
  const t = useEditor((s) => s.currentTime);
  const dur = useEditor((s) => projectDuration(s.project));
  const setTime = useEditor((s) => s.setTime);
  return (
    <div className="flex h-10 shrink-0 items-center justify-center gap-1 border-t border-ed-line px-2 text-xs lg:h-11">
      <span className="shrink-0 text-right text-[11px] tabular-nums text-ed-text">
        {fmtTime(t, true)} <span className="text-ed-muted">/ {fmtTime(dur, true)}</span>
      </span>
      <IconButton label="ไปต้นคลิป" onClick={() => setTime(0)}>
        <SkipBack size={16} />
      </IconButton>
      <button
        type="button"
        aria-label={playing ? "หยุด" : "เล่น"}
        onClick={() => {
          if (!playing && t >= dur - 0.05) setTime(0);
          setPlaying(!playing);
        }}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-black hover:bg-ed-accent"
      >
        {playing ? <Pause size={16} /> : <Play size={16} className="translate-x-px" />}
      </button>
      <IconButton label="ไปท้ายคลิป" onClick={() => setTime(dur)}>
        <SkipForward size={16} />
      </IconButton>
      <IconButton label="แสดงเซฟโซน TikTok" active={safe} onClick={() => setSafe(!safe)}>
        <ShieldCheck size={16} />
      </IconButton>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Maximize, Minimize, Pause, Play, ShieldCheck, StepBack, StepForward } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { ASPECT_SIZES, type Clip, type Transform } from "@/lib/editor/types";
import { projectDuration } from "@/lib/editor/ops";
import { renderFrame, type LayoutBox } from "@/lib/editor/render";
import { PreviewMedia } from "@/lib/editor/playback";
import { clipTime, transformAt, writeValues } from "@/lib/editor/keyframes";
import { FONT_FAMILIES, ensureVideoFonts } from "./fonts-client";
import { AspectSelect } from "./TopBar";
import { editorApi, stepFrames, togglePlay } from "./actions";
import { IconButton, fmtTime } from "./ui";

const subscribeFullscreen = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
};

type Drag =
  | { mode: "move"; id: string; px: number; py: number; start: Transform }
  | { mode: "scale"; id: string; cx: number; cy: number; d0: number; start: Transform };

function hasTransform(c: Clip): c is Clip & { transform: Transform } {
  return "transform" in c;
}

export function Preview() {
  const rootRef = useRef<HTMLDivElement>(null);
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
  const size = ASPECT_SIZES[aspect];

  // full screen shows the player alone (the transport stays, so playback is still in reach)
  useEffect(() => {
    editorApi.toggleFullscreen = () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void rootRef.current?.requestFullscreen?.().catch(() => useEditor.getState().say("เบราว์เซอร์นี้เปิดเต็มจอไม่ได้"));
    };
    return () => {
      editorApi.toggleFullscreen = undefined;
    };
  }, []);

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
    // start from what is on screen now: with keyframes that is the value under the playhead
    const start = { ...transformAt(clip, clipTime(clip, st.currentTime)) };
    dragRef.current = isHandle
      ? { mode: "scale", id: clip.id, cx: b.cx, cy: b.cy, d0: Math.hypot(x - b.cx, y - b.cy) || 1, start }
      : { mode: "move", id: clip.id, px: x, py: y, start };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    const k = scale();
    const x = (e.clientX - rect.left) * k,
      y = (e.clientY - rect.top) * k;
    const now = useEditor.getState().currentTime;
    useEditor.getState().live((p) => ({
      ...p,
      clips: p.clips.map((cl) => {
        if (cl.id !== d.id || !hasTransform(cl)) return cl;
        // a keyframed value gets a key at the playhead; the rest change the clip itself
        const lt = clipTime(cl, now);
        if (d.mode === "move") {
          let nx = d.start.x + (x - d.px) / c.width;
          let ny = d.start.y + (y - d.py) / c.height;
          // snap to centre lines
          if (Math.abs(nx - 0.5) < 0.012) nx = 0.5;
          if (Math.abs(ny - 0.5) < 0.012) ny = 0.5;
          return writeValues(cl, lt, { x: nx, y: ny });
        }
        const s = Math.max(0.1, Math.min(6, d.start.scale * (Math.hypot(x - d.cx, y - d.cy) / d.d0)));
        return writeValues(cl, lt, { scale: s });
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
    <div ref={rootRef} className="flex h-full min-h-0 flex-col bg-ed-bg [&:fullscreen]:bg-n-900">
      <div ref={wrapRef} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden">
        <div className="relative" style={{ width: box.w, height: box.h }}>
          <canvas ref={canvasRef} className="block h-full w-full rounded-md bg-black shadow-object ring-1 ring-n-900/10" />
          <div
            className="absolute inset-0 cursor-default touch-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {selBox && (
              <div
                className="pointer-events-none absolute border-2 border-sky outline outline-1 outline-white/80"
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
                  className="pointer-events-auto absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize rounded-full border-2 border-sky bg-white shadow lg:-bottom-2 lg:-right-2 lg:h-4 lg:w-4"
                />
              </div>
            )}
            {showSafe && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-x-0 top-0 border-b border-dashed border-bad/80 bg-bad/10" style={{ height: "6.5%" }} />
                <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-bad/80 bg-bad/10" style={{ height: "16%" }} />
                <div
                  className="absolute right-0 border-l border-dashed border-bad/80 bg-bad/10"
                  style={{ top: "38%", bottom: "16%", width: "13%" }}
                />
                <span className="absolute left-2 top-[7%] rounded bg-bad px-1.5 text-[10px] text-white">เซฟโซน TikTok</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <PlayerBar playing={playing} safe={safe} setSafe={setSafe} canSafe={aspect === "9:16"} />
    </div>
  );
}

function PlayerBar({ playing, safe, setSafe, canSafe }: { playing: boolean; safe: boolean; setSafe: (v: boolean) => void; canSafe: boolean }) {
  const t = useEditor((s) => s.currentTime);
  const dur = useEditor((s) => projectDuration(s.project));
  const full = useSyncExternalStore(subscribeFullscreen, () => !!document.fullscreenElement, () => false);
  const canFull = useSyncExternalStore(subscribeFullscreen, () => !!document.fullscreenEnabled, () => false);
  return (
    <div className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-1 border-t border-ed-line bg-ed-panel px-2 text-xs lg:h-11 lg:px-3">
      <span className="whitespace-nowrap text-[12px] tabular-nums text-ed-text" aria-label="เวลาปัจจุบันและความยาวทั้งหมด">
        {fmtTime(t, true)} <span className="text-ed-muted">/ {fmtTime(dur, true)}</span>
      </span>
      <div className="flex items-center gap-0.5">
        <IconButton label="ถอยหนึ่งเฟรม" keys="←" onClick={() => stepFrames(-1)}>
          <StepBack size={16} />
        </IconButton>
        <button
          type="button"
          aria-label={playing ? "หยุด" : "เล่น"}
          title={playing ? "หยุด (Space)" : "เล่น (Space)"}
          onClick={togglePlay}
          className="mx-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ed-text text-white transition-colors hover:bg-n-700 active:scale-[0.96] lg:h-9 lg:w-9"
        >
          {playing ? <Pause size={16} /> : <Play size={16} className="translate-x-px" />}
        </button>
        <IconButton label="ไปข้างหน้าหนึ่งเฟรม" keys="→" onClick={() => stepFrames(1)}>
          <StepForward size={16} />
        </IconButton>
      </div>
      <div className="flex items-center justify-end gap-0.5">
        <AspectSelect className="mr-1 hidden lg:block" />
        {canSafe && (
          <IconButton label="แสดงเซฟโซน TikTok" active={safe} onClick={() => setSafe(!safe)}>
            <ShieldCheck size={16} />
          </IconButton>
        )}
        {canFull && (
          <IconButton label={full ? "ออกจากเต็มจอ" : "ดูเต็มจอ"} keys="mod+shift+f" onClick={() => editorApi.toggleFullscreen?.()}>
            {full ? <Minimize size={16} /> : <Maximize size={16} />}
          </IconButton>
        )}
      </div>
    </div>
  );
}

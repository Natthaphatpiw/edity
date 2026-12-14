"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Maximize, Minimize, Pause, Play, ShieldCheck, StepBack, StepForward } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { ASPECT_SIZES, type Clip, type ClipMask, type Transform } from "@/lib/editor/types";
import { projectDuration } from "@/lib/editor/ops";
import { renderFrame, type LayoutBox } from "@/lib/editor/render";
import { PreviewMedia } from "@/lib/editor/playback";
import { clipTime, hasKeys, transformAt, writeValues } from "@/lib/editor/keyframes";
import { FONT_FAMILIES, ensureVideoFonts } from "./fonts-client";
import { AspectSelect } from "./TopBar";
import { editorApi, stepFrames, togglePlay } from "./actions";
import { IconButton, cx, fmtTime } from "./ui";

const subscribeFullscreen = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
};

type Drag =
  | { mode: "move"; id: string; px: number; py: number; start: Transform; lt: number }
  | { mode: "scale"; id: string; cx: number; cy: number; d0: number; start: Transform; lt: number }
  | ({ mode: "mask-move" } & MaskDrag)
  | ({ mode: "mask-size" } & MaskDrag);
type MaskDrag = { id: string; px: number; py: number; start: ClipMask; box: LayoutBox; flipH: boolean; flipV: boolean };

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
  const picking = useEditor((s) => !!s.pickColor);
  // the mask of the selected picture can be moved on the picture while its colour tools are open
  const maskClip = useEditor((s) => {
    if (s.inspectorTab !== "adjust" || s.selection.length !== 1) return null;
    const c = s.project.clips.find((x) => x.id === s.selection[0]);
    return c && (c.type === "video" || c.type === "image") && c.mask ? c : null;
  });

  // Esc leaves colour picking
  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      useEditor.setState({ pickColor: null });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [picking]);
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

  /** green screen: reads the colour under the click from the picture as it is without the key */
  const pickAt = (x: number, y: number) => {
    const st = useEditor.getState();
    const id = st.pickColor;
    const c = canvasRef.current!;
    const engine = engineRef.current;
    useEditor.setState({ pickColor: null });
    if (!id || !engine) return;
    const cv = document.createElement("canvas");
    cv.width = c.width;
    cv.height = c.height;
    const g = cv.getContext("2d", { willReadFrequently: true })!;
    // a spot that is already see-through still has to give its own colour, so the key is left out of this one frame
    const project = { ...st.project, clips: st.project.clips.map((cl) => (cl.id === id ? ({ ...cl, chroma: undefined } as Clip) : cl)) };
    renderFrame(g, project, Math.min(st.currentTime, Math.max(0, projectDuration(project) - 1e-3)), {
      width: c.width,
      height: c.height,
      fonts: FONT_FAMILIES,
      sources: { video: (cl) => engine.videoFrame(cl), image: (aid) => engine.image(project, aid) },
    });
    try {
      const px = g.getImageData(Math.max(0, Math.min(c.width - 3, Math.round(x) - 1)), Math.max(0, Math.min(c.height - 3, Math.round(y) - 1)), 3, 3).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < px.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += px[i + j];
      const color = `#${sum.map((v) => Math.round(v / (px.length / 4)).toString(16).padStart(2, "0")).join("")}`;
      st.commit((p) => ({
        ...p,
        clips: p.clips.map((cl) =>
          cl.id === id && (cl.type === "video" || cl.type === "image") ? { ...cl, chroma: { tolerance: 0.35, softness: 0.2, spill: 0.5, ...cl.chroma, color } } : cl,
        ),
      }));
      st.say(`ลบสี ${color} แล้ว ถ้ายังเหลือขอบให้เพิ่ม "ช่วงสีที่ลบ"`);
    } catch {
      // a picture from another site that does not allow reading
      st.say("อ่านสีจากภาพนี้ไม่ได้ ให้เลือกสีจากช่องสีแทน");
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const k = scale();
    const x = (e.clientX - rect.left) * k,
      y = (e.clientY - rect.top) * k;
    const st = useEditor.getState();
    if (st.pickColor) return pickAt(x, y);
    const grabbed = (e.target as HTMLElement).dataset.handle;
    if ((grabbed === "mask-move" || grabbed === "mask-size") && selBox && maskClip?.mask) {
      st.beginGesture();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = { mode: grabbed, id: maskClip.id, px: x, py: y, start: { ...maskClip.mask }, box: selBox, flipH: !!maskClip.flipH, flipV: !!maskClip.flipV };
      return;
    }
    const isHandle = grabbed === "scale";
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
    // a keyed value is set at one moment: the video stops there, or every frame of the drag would get a key
    if (st.playing && (["x", "y", "scale"] as const).some((k) => hasKeys(clip, k))) st.setPlaying(false);
    // start from what is on screen now: with keyframes that is the value under the playhead
    const lt = clipTime(clip, useEditor.getState().currentTime);
    const start = { ...transformAt(clip, lt) };
    dragRef.current = isHandle
      ? { mode: "scale", id: clip.id, cx: b.cx, cy: b.cy, d0: Math.hypot(x - b.cx, y - b.cy) || 1, start, lt }
      : { mode: "move", id: clip.id, px: x, py: y, start, lt };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    const k = scale();
    const x = (e.clientX - rect.left) * k,
      y = (e.clientY - rect.top) * k;
    if (d.mode === "mask-move" || d.mode === "mask-size") {
      // into the picture's own axes (it may be turned), then into shares of the picture
      const r = (-d.box.rotation * Math.PI) / 180;
      const local = (px: number, py: number) => {
        const dx = px - d.box.cx,
          dy = py - d.box.cy;
        return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)];
      };
      const [lx, ly] = local(x, y);
      const [sx, sy] = local(d.px, d.py);
      const fx = d.flipH ? -1 : 1,
        fy = d.flipV ? -1 : 1;
      const share = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
      let mask: ClipMask;
      if (d.mode === "mask-move") mask = { ...d.start, x: share(d.start.x + (fx * (lx - sx)) / d.box.w, 0, 1), y: share(d.start.y + (fy * (ly - sy)) / d.box.h, 0, 1) };
      else {
        const mcx = (d.start.x - 0.5) * d.box.w * fx,
          mcy = (d.start.y - 0.5) * d.box.h * fy;
        mask = { ...d.start, w: share((2 * Math.abs(lx - mcx)) / d.box.w, 0.02, 1.5), h: share((2 * Math.abs(ly - mcy)) / d.box.h, 0.02, 1.5) };
      }
      useEditor.getState().live((p) => ({ ...p, clips: p.clips.map((cl) => (cl.id === d.id ? ({ ...cl, mask } as Clip) : cl)) }));
      return;
    }
    const m = d; // the move or scale drag, as narrowed above
    useEditor.getState().live((p) => ({
      ...p,
      clips: p.clips.map((cl) => {
        if (cl.id !== m.id || !hasTransform(cl)) return cl;
        // a keyframed value gets a key at the playhead; the rest change the clip itself
        const lt = m.lt;
        if (m.mode === "move") {
          let nx = m.start.x + (x - m.px) / c.width;
          let ny = m.start.y + (y - m.py) / c.height;
          // snap to centre lines
          if (Math.abs(nx - 0.5) < 0.012) nx = 0.5;
          if (Math.abs(ny - 0.5) < 0.012) ny = 0.5;
          return writeValues(cl, lt, { x: nx, y: ny });
        }
        const s = Math.max(0.1, Math.min(6, m.start.scale * (Math.hypot(x - m.cx, y - m.cy) / m.d0)));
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
          <canvas ref={canvasRef} role="img" aria-label="ภาพคลิปที่กำลังตัดต่อ" className="block h-full w-full rounded-md bg-black shadow-object ring-1 ring-n-900/10" />
          <div
            className={cx("absolute inset-0 touch-none", picking ? "cursor-crosshair" : "cursor-default")}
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
                {maskClip?.mask && maskClip.id === selBox.clipId && !picking && (
                  <div
                    data-handle="mask-move"
                    className={cx("pointer-events-auto absolute cursor-move border-2 border-dashed border-white outline outline-1 outline-n-900/60", maskClip.mask.shape === "ellipse" && "rounded-[50%]")}
                    style={{
                      left: `${((maskClip.flipH ? 1 - maskClip.mask.x : maskClip.mask.x) - maskClip.mask.w / 2) * 100}%`,
                      top: `${((maskClip.flipV ? 1 - maskClip.mask.y : maskClip.mask.y) - maskClip.mask.h / 2) * 100}%`,
                      width: `${maskClip.mask.w * 100}%`,
                      height: `${maskClip.mask.h * 100}%`,
                    }}
                  >
                    <div
                      data-handle="mask-size"
                      className="absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize rounded-full border-2 border-n-900 bg-white shadow before:absolute before:-inset-2 before:content-[''] mouse:-bottom-2 mouse:-right-2 mouse:h-4 mouse:w-4"
                    />
                  </div>
                )}
                <div
                  data-handle="scale"
                  className="pointer-events-auto absolute -bottom-3 -right-3 h-6 w-6 cursor-nwse-resize rounded-full border-2 border-sky bg-white shadow mouse:-bottom-2 mouse:-right-2 mouse:h-4 mouse:w-4"
                />
              </div>
            )}
            {picking && (
              <p className="pointer-events-none absolute inset-x-0 top-2 mx-auto w-fit rounded-full bg-ed-text px-3 py-1 text-xs text-white shadow">คลิกบนภาพตรงสีที่จะลบ (Esc เพื่อยกเลิก)</p>
            )}
            {showSafe && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-x-0 top-0 border-b border-dashed border-bad/80 bg-bad/10" style={{ height: "6.5%" }} />
                <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-bad/80 bg-bad/10" style={{ height: "16%" }} />
                <div
                  className="absolute right-0 border-l border-dashed border-bad/80 bg-bad/10"
                  style={{ top: "38%", bottom: "16%", width: "13%" }}
                />
                <span className="absolute left-2 top-[7%] rounded bg-bad px-1.5 text-xs text-white">เซฟโซน TikTok</span>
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
    <div className="@container shrink-0 border-t border-ed-line bg-ed-panel">
      <div className="grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-1 px-2 text-xs mouse:h-11 mouse:px-3 @max-[17rem]:px-1">
        <span className="whitespace-nowrap text-xs tabular-nums text-ed-text" aria-label="เวลาปัจจุบันและความยาวทั้งหมด">
          {fmtTime(t, true)} <span className="text-ed-muted @max-[17rem]:hidden">/ {fmtTime(dur, true)}</span>
        </span>
        <div className="flex items-center gap-0.5">
          <span className="@max-[17rem]:hidden">
            <IconButton label="ถอยหนึ่งเฟรม" keys="←" onClick={() => stepFrames(-1)}>
              <StepBack size={16} />
            </IconButton>
          </span>
          <button
            type="button"
            aria-label={playing ? "หยุด" : "เล่น"}
            title={playing ? "หยุด (Space)" : "เล่น (Space)"}
            onClick={togglePlay}
            className="mx-0.5 grid h-9 w-10 shrink-0 place-items-center rounded-full bg-ed-text text-white transition-colors hover:bg-n-700 active:scale-[0.96] pointer-coarse:h-11 mouse:w-9"
          >
            {playing ? <Pause size={16} /> : <Play size={16} className="translate-x-px" />}
          </button>
          <span className="@max-[17rem]:hidden">
            <IconButton label="ไปข้างหน้าหนึ่งเฟรม" keys="→" onClick={() => stepFrames(1)}>
              <StepForward size={16} />
            </IconButton>
          </span>
        </div>
        <div className="flex items-center justify-end gap-0.5">
          <AspectSelect className="mr-1 hidden mouse:block" />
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
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Hand, Maximize, Minimize, Minus, Pause, Play, Plus, ShieldCheck, StepBack, StepForward } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { ASPECT_SIZES, type Clip, type ClipMask, type Transform } from "@/lib/editor/types";
import { projectDuration } from "@/lib/editor/ops";
import { renderFrame, type LayoutBox } from "@/lib/editor/render";
import { PreviewMedia } from "@/lib/editor/playback";
import { clipTime, hasKeys, transformAt, writeValues } from "@/lib/editor/keyframes";
import { FONT_FAMILIES, ensureTextFonts, ensureVideoFonts, projectTexts } from "./fonts-client";
import { AspectSelect } from "./TopBar";
import { editorApi, stepFrames, togglePlay } from "./actions";
import { fmtClock, parseClock, tickFor } from "@/lib/editor/timescale";
import { IconButton, cx } from "./ui";
import { safeAreaFor, type SafeSurface } from "@/lib/ai/catalog";
import { press } from "@/components/ui/Button";

/** the app screens a creator can check the frame against */
const SAFE_VIEWS: { id: string; label: string; platform: string; surface: SafeSurface }[] = [
  { id: "tiktok-shop", label: "TikTok มีตะกร้า", platform: "tiktok", surface: "shop" },
  { id: "tiktok", label: "TikTok โพสต์ปกติ", platform: "tiktok", surface: "organic" },
  { id: "tiktok-ads", label: "TikTok โฆษณา", platform: "tiktok", surface: "ads" },
  { id: "reels", label: "Instagram Reels", platform: "reels", surface: "organic" },
  { id: "shorts", label: "YouTube Shorts", platform: "shorts", surface: "organic" },
];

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

/** how far the player zooms: 1 is the whole picture fitted to its panel */
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 16;
const ZOOMS = [0.5, 1, 2, 4, 8, 16];
/** the zoom, and how far the picture's centre sits from the panel's centre (px) */
interface View {
  z: number;
  x: number;
  y: number;
}
const FIT: View = { z: 1, x: 0, y: 0 };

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
  /** the picture at its fitted size; `view` enlarges and moves it */
  const [fit, setFit] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>(FIT);
  const [hand, setHand] = useState(false);
  const panRef = useRef<{ px: number; py: number; from: View } | null>(null);
  const [selBox, setSelBox] = useState<LayoutBox | null>(null);
  const [safe, setSafe] = useState(false);
  const [safeView, setSafeView] = useState(SAFE_VIEWS[0].id);

  const aspect = useEditor((s) => s.project.aspectRatio);
  const playing = useEditor((s) => s.playing);
  const clips = useEditor((s) => s.project.clips);
  // accented Latin letters (é, ç, ő) sit in font files the canvas never asks for on its own
  useEffect(() => void ensureTextFonts(projectTexts({ clips })), [clips]);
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
      setFit({ w: Math.max(10, Math.floor(size.w * s)), h: Math.max(10, Math.floor(size.h * s)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [size.w, size.h]);

  const box = { w: fit.w * view.z, h: fit.h * view.z };
  // the picture is drawn as fine as the screen can show it, up to the size it exports at. While zooming
  // the size goes up in steps, so the canvas is not rebuilt at every notch of the wheel
  const dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  const wantW = Math.round(box.w * dpr);
  const cw = Math.min(size.w, view.z === 1 ? wantW : Math.ceil(wantW / 160) * 160);
  const ch = Math.round((cw * size.h) / size.w);

  /** zoom around a point of the panel (px from its centre); the moment under the fingers stays under them */
  const zoomTo = useCallback((next: (z: number) => number, cx = 0, cy = 0, dx = 0, dy = 0) => {
    setView((v) => {
      const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next(v.z)));
      if (z <= 1) return { z, x: 0, y: 0 };
      const f = z / v.z;
      // half the picture is the furthest it can be pushed, so it is never lost off the panel
      const el = canvasRef.current;
      const halfW = ((el?.clientWidth ?? 0) * f) / 2;
      const halfH = ((el?.clientHeight ?? 0) * f) / 2;
      const hold = (n: number, max: number) => Math.max(-max, Math.min(max, n));
      return { z, x: hold(cx - (cx - v.x) * f + dx, halfW), y: hold(cy - (cy - v.y) * f + dy, halfH) };
    });
  }, []);

  useEffect(() => {
    editorApi.zoomPreview = (factor) => zoomTo((z) => z * factor);
    editorApi.fitPreview = () => setView(FIT);
    return () => {
      editorApi.zoomPreview = undefined;
      editorApi.fitPreview = undefined;
    };
  }, [zoomTo]);

  // wheel with ctrl/cmd (and a trackpad pinch) zooms, a plain wheel moves a zoomed picture; two fingers do both
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const at = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      return [x - r.left - r.width / 2, y - r.top - r.height / 2] as const;
    };
    const onWheel = (e: WheelEvent) => {
      const zooming = e.ctrlKey || e.metaKey;
      e.preventDefault();
      if (!zooming) return zoomTo((z) => z, 0, 0, -e.deltaX, -e.deltaY);
      const step = Math.abs(e.deltaY) < 40 ? e.deltaY * 0.012 : Math.sign(e.deltaY) * 0.22;
      zoomTo((z) => z * Math.exp(-step), ...at(e.clientX, e.clientY));
    };
    let last: { d: number; x: number; y: number } | null = null;
    const read = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      // the first finger may have started to move a layer: put it back, this is a pinch
      const st = useEditor.getState();
      if (dragRef.current && st.gestureBase) useEditor.setState({ project: st.gestureBase });
      if (dragRef.current) st.endGesture();
      dragRef.current = null;
      panRef.current = null;
      last = read(e);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !last) return;
      e.preventDefault();
      const now = read(e);
      const f = now.d / last.d;
      zoomTo((z) => z * f, ...at(now.x, now.y), now.x - last.x, now.y - last.y);
      last = now;
    };
    const onTouchEnd = () => {
      last = null;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [zoomTo]);

  /** the hand tool, the middle mouse button, and a drag on the ground around a zoomed picture move the picture */
  const panDown = (e: React.PointerEvent) => {
    const ground = e.target === e.currentTarget;
    if (view.z <= 1 || !(hand || e.button === 1 || (ground && e.button === 0))) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    panRef.current = { px: e.clientX, py: e.clientY, from: view };
  };
  const panMove = (e: React.PointerEvent) => {
    const p = panRef.current;
    if (!p) return;
    e.stopPropagation();
    setView({ ...p.from, x: Math.max(-box.w / 2, Math.min(box.w / 2, p.from.x + e.clientX - p.px)), y: Math.max(-box.h / 2, Math.min(box.h / 2, p.from.y + e.clientY - p.py)) });
  };
  const panUp = (e: React.PointerEvent) => {
    if (!panRef.current) return;
    e.stopPropagation();
    panRef.current = null;
  };

  // render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || cw <= 0) return;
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
        } else if (st.playUntil !== null && t >= st.playUntil) {
          // a short look at one moment (a transition just chosen) ends here, and the playhead goes back to where the work is
          const back = st.playBack;
          st.setPlaying(false);
          if (back !== null) t = Math.min(back, dur);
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
          image: (id, c) => engine.image(st.project, id, c),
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
  }, [cw, ch]);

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
      sources: { video: (cl) => engine.videoFrame(cl), image: (aid, c) => engine.image(project, aid, c) },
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

  // canvas px per CSS px
  const k = box.w ? cw / box.w : 1;
  const showSafe = safe && aspect === "9:16";

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col [&:fullscreen]:bg-n-900">
      <div
        ref={wrapRef}
        className={cx("relative min-h-0 flex-1 touch-none overflow-hidden", view.z > 1 && "cursor-grab active:cursor-grabbing")}
        onPointerDownCapture={panDown}
        onPointerMoveCapture={panMove}
        onPointerUpCapture={panUp}
        onPointerCancelCapture={panUp}
      >
        <div className="absolute left-1/2 top-1/2" style={{ width: box.w, height: box.h, transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))` }}>
          <canvas ref={canvasRef} role="img" aria-label="ภาพคลิปที่กำลังตัดต่อ" className={cx("block h-full w-full bg-black shadow-lift", view.z > 1 ? "rounded-none" : "rounded-xl")} />
          <div
            className={cx("absolute inset-0 touch-none", picking ? "cursor-crosshair" : hand && view.z > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default")}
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
            {showSafe && <SafeOverlay view={safeView} setView={setSafeView} />}
          </div>
        </div>
      </div>
      <PlayerBar playing={playing} safe={safe} setSafe={setSafe} canSafe={aspect === "9:16"} zoom={view.z} setZoom={(z) => zoomTo(() => z)} hand={hand} setHand={setHand} />
    </div>
  );
}

/** what the platform draws over a 9:16 frame, so text and pictures can be kept out from under it */
function SafeOverlay({ view, setView }: { view: string; setView: (v: string) => void }) {
  const v = SAFE_VIEWS.find((x) => x.id === view) ?? SAFE_VIEWS[0];
  const a = safeAreaFor(v.platform, v.surface);
  const pct = (n: number) => `${n * 100}%`;
  const band = "absolute border-dashed border-bad/80 bg-bad/15";
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
      <div className={cx(band, "inset-x-0 top-0 border-b")} style={{ height: pct(a.top) }} />
      <div className={cx(band, "inset-x-0 bottom-0 border-t")} style={{ height: pct(a.bottom) }} />
      <div className={cx(band, "left-0 border-r")} style={{ top: pct(a.top), bottom: pct(a.bottom), width: pct(a.left) }} />
      <div className={cx(band, "right-0 border-l")} style={{ top: pct(Math.max(a.top, a.rightFrom)), bottom: pct(a.bottom), width: pct(a.right) }} />
      {a.corner && <div className={cx(band, "left-0 border-b border-r")} style={{ top: pct(a.top), width: pct(a.corner.x1), height: pct(a.corner.y1 - a.top) }} />}
      {/* the profile grid shows the middle 3:4 of the frame as the cover */}
      <div className="absolute inset-x-0 border-y border-dashed border-white/70" style={{ top: "12.5%", bottom: "12.5%" }} />
      <span className="absolute bottom-[12.5%] left-1 translate-y-full rounded-sm bg-n-900/70 px-1 text-[11px] leading-5 text-white">กรอบปกโปรไฟล์</span>
      <label className="pointer-events-auto absolute right-1 top-1">
        <span className="sr-only">ดูเซฟโซนของ</span>
        <select
          value={v.id}
          onChange={(e) => setView(e.target.value)}
          className="h-7 rounded-lg border border-bad/60 bg-white px-1.5 text-xs text-ed-text shadow-object outline-none focus-visible:ring-2 focus-visible:ring-ed-accent pointer-coarse:h-11"
        >
          {SAFE_VIEWS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** the moment under the playhead. Click it to type one: 4.25, 1:02.5 or 00:04.123456 */
function Clock({ decimals }: { decimals: number }) {
  const t = useEditor((s) => s.currentTime);
  const [typed, setTyped] = useState<string | null>(null);
  const go = () => {
    const to = typed === null ? null : parseClock(typed);
    if (to !== null) useEditor.getState().setTime(to);
    setTyped(null);
  };
  if (typed !== null)
    return (
      <input
        autoFocus
        inputMode="decimal"
        aria-label="ไปที่เวลา"
        value={typed}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={go}
        onKeyDown={(e) => {
          if (e.key === "Enter") go();
          if (e.key === "Escape") setTyped(null);
        }}
        className="tnum h-8 w-32 rounded-lg bg-white px-2 text-sm text-ed-text outline-none ring-1 ring-ed-accent pointer-coarse:h-11"
      />
    );
  return (
    <button
      type="button"
      aria-label={`เวลาปัจจุบัน ${fmtClock(t, decimals)} กดเพื่อพิมพ์เวลาที่จะไป`}
      title="กดเพื่อพิมพ์เวลาที่จะไป ละเอียดได้ถึง 0.000001 วินาที"
      onClick={() => {
        useEditor.getState().setPlaying(false);
        setTyped(fmtClock(t, decimals));
      }}
      className="tnum -mx-1 h-8 whitespace-nowrap rounded-lg px-1 text-sm text-ed-text transition-colors hover:bg-n-200/60 pointer-coarse:h-11"
    >
      {fmtClock(t, decimals)}
    </button>
  );
}

const zoomName = (z: number) => (z === 1 ? "พอดีจอ" : `${Math.round(z * 100)}%`);

function PlayerBar({
  playing,
  safe,
  setSafe,
  canSafe,
  zoom,
  setZoom,
  hand,
  setHand,
}: {
  playing: boolean;
  safe: boolean;
  setSafe: (v: boolean) => void;
  canSafe: boolean;
  zoom: number;
  setZoom: (z: number) => void;
  hand: boolean;
  setHand: (v: boolean) => void;
}) {
  const dur = useEditor((s) => projectDuration(s.project));
  // the clock reads as finely as the ruler: the closer the timeline, the more digits
  const decimals = useEditor((s) => Math.max(2, tickFor(s.pxPerSec).decimals));
  const full = useSyncExternalStore(subscribeFullscreen, () => !!document.fullscreenElement, () => false);
  const canFull = useSyncExternalStore(subscribeFullscreen, () => !!document.fullscreenEnabled, () => false);
  const known = ZOOMS.includes(zoom);
  return (
    <div className="@container shrink-0 [:fullscreen_&]:bg-white">
      <div className="flex h-14 items-center gap-1 px-3 mouse:h-13 @max-[17rem]:h-12 @max-[17rem]:px-1.5">
        <button
          type="button"
          aria-label={playing ? "หยุด" : "เล่น"}
          title={playing ? "หยุด (Space)" : "เล่น (Space)"}
          onClick={togglePlay}
          className={cx("mr-1.5 grid size-11 shrink-0 place-items-center rounded-full bg-white text-ed-text shadow-raise hover:bg-raise-hover mouse:size-10", press)}
        >
          {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}
        </button>
        <Clock decimals={decimals} />
        <span className="tnum whitespace-nowrap text-sm text-ed-muted @max-[26rem]:hidden">/ {fmtClock(dur, 2)}</span>
        <span className="ml-1 flex items-center @max-[34rem]:hidden">
          <IconButton label="ถอยหนึ่งเฟรม" keys="←" onClick={() => stepFrames(-1)}>
            <StepBack size={16} />
          </IconButton>
          <IconButton label="ไปข้างหน้าหนึ่งเฟรม" keys="→" onClick={() => stepFrames(1)}>
            <StepForward size={16} />
          </IconButton>
        </span>

        <div className="ml-auto flex items-center gap-1">
          {zoom > 1 && (
            <IconButton label="มือ ลากเพื่อเลื่อนภาพ" active={hand} onClick={() => setHand(!hand)}>
              <Hand size={16} />
            </IconButton>
          )}
          {/* narrow players: fingers zoom, and this puts the whole picture back */}
          {zoom !== 1 && (
            <button type="button" onClick={() => setZoom(1)} className="h-9 whitespace-nowrap rounded-full bg-white px-3 text-xs text-ed-text shadow-raise pointer-coarse:h-11 @min-[30rem]:hidden">
              พอดีจอ
            </button>
          )}
          <span className="flex items-center rounded-full bg-white shadow-raise @max-[30rem]:hidden">
            <IconButton label="ซูมจอพรีวิวออก" keys="-" disabled={zoom <= ZOOM_MIN} onClick={() => setZoom(zoom / 1.25)}>
              <Minus size={15} />
            </IconButton>
            <select
              aria-label="ซูมจอพรีวิว"
              title="ซูมจอพรีวิว (⌘ หรือ Ctrl พร้อมล้อเมาส์ก็ได้)"
              value={known ? zoom : "now"}
              onChange={(e) => e.target.value !== "now" && setZoom(parseFloat(e.target.value))}
              className="tnum h-8 cursor-pointer appearance-none bg-transparent text-center text-xs text-ed-text outline-none [text-align-last:center] pointer-coarse:h-11"
            >
              {!known && <option value="now">{zoomName(zoom)}</option>}
              {ZOOMS.map((z) => (
                <option key={z} value={z}>
                  {zoomName(z)}
                </option>
              ))}
            </select>
            <IconButton label="ซูมจอพรีวิวเข้า" keys="=" disabled={zoom >= ZOOM_MAX} onClick={() => setZoom(zoom * 1.25)}>
              <Plus size={15} />
            </IconButton>
          </span>
          <AspectSelect />
          {canSafe && (
            <IconButton label="แสดงเซฟโซน" active={safe} className="@max-[17rem]:hidden" onClick={() => setSafe(!safe)}>
              <ShieldCheck size={16} />
            </IconButton>
          )}
          {canFull && (
            <IconButton label={full ? "ออกจากเต็มจอ" : "ดูเต็มจอ"} keys="mod+shift+f" className="@max-[22rem]:hidden" onClick={() => editorApi.toggleFullscreen?.()}>
              {full ? <Minimize size={16} /> : <Maximize size={16} />}
            </IconButton>
          )}
        </div>
      </div>
    </div>
  );
}

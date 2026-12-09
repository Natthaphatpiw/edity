"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Copy,
  Eye,
  EyeOff,
  Film,
  Lock,
  Magnet,
  Redo2,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Layers,
} from "lucide-react";
import { useEditor, type AssetSignals } from "@/lib/editor/store";
import type { Clip, Project, Track, TrackKind } from "@/lib/editor/types";
import { clipEnd } from "@/lib/editor/types";
import { compactMain, findTrackFor, isFree, mainTrack, projectDuration, snapPoints, trimClip } from "@/lib/editor/ops";
import { addAssetToTimeline, deleteSelection, duplicateSelection, splitSelectionAtPlayhead, addLibraryItem } from "./actions";
import { IconButton, cx, fmtTime } from "./ui";
import { findLibraryItem } from "@/lib/library/catalog";

const HEADER_DESKTOP = 132;
const HEADER_COMPACT = 88;
const laneH = (t: Track) => (t.kind === "video" ? 56 : 40);

const TRACK_ICON: Record<TrackKind, typeof Film> = {
  video: Film,
  overlay: Layers,
  text: Type,
  audio: AudioLines,
  effect: Sparkles,
};

function compatible(clip: Clip, track: Track) {
  switch (clip.type) {
    case "video":
    case "image":
      return track.kind === "video" || track.kind === "overlay";
    case "audio":
      return track.kind === "audio";
    case "text":
    case "sticker":
      return track.kind === "text";
    case "effect":
      return track.kind === "effect";
  }
}

function clipColor(c: Clip) {
  switch (c.type) {
    case "video":
      return "bg-sky-900/70 ring-sky-400/40";
    case "image":
      return "bg-indigo-900/70 ring-indigo-400/40";
    case "audio":
      return c.role === "music" ? "bg-emerald-900/70 ring-emerald-400/40" : "bg-teal-900/70 ring-teal-400/40";
    case "text":
      return c.role === "caption" ? "bg-amber-900/70 ring-amber-400/40" : "bg-orange-800/70 ring-orange-400/40";
    case "sticker":
      return "bg-pink-900/70 ring-pink-400/40";
    case "effect":
      return "bg-fuchsia-900/70 ring-fuchsia-400/40";
  }
}

function clipLabel(c: Clip, p: Project) {
  if (c.type === "text") return c.text;
  if (c.type === "sticker") return c.emoji;
  if (c.type === "effect") return c.effect;
  const a = p.assets.find((x) => "assetId" in c && x.id === c.assetId);
  const speed = (c.type === "video" || c.type === "audio") && c.speed !== 1 ? ` · ${c.speed}x` : "";
  return (a?.name ?? c.name ?? "") + speed;
}

export function Timeline() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const pps = useEditor((s) => s.pxPerSec);
  const snapping = useEditor((s) => s.snapping);
  const signals = useEditor((s) => s.signals);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [compactHeader, setCompactHeader] = useState(false);
  const headerW = compactHeader ? HEADER_COMPACT : HEADER_DESKTOP;
  const duration = projectDuration(project);
  const contentW = Math.max((duration + 10) * pps, 600);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCompactHeader(el.clientWidth < 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const s = useEditor.getState;

  // ---- dragging clips ----
  const startDrag = (e: React.PointerEvent, clip: Clip, mode: "move" | "trim-start" | "trim-end") => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const st = s();
    const track = st.project.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    if (!st.selection.includes(clip.id) || e.shiftKey) st.select([clip.id], e.shiftKey);
    st.beginGesture();
    const base = st.project;
    const x0 = e.clientX;
    const snaps = snapPoints(base, [clip.id]);
    const snapTol = 8 / st.pxPerSec;
    const snap = (t: number) => {
      if (!s().snapping) return t;
      const cand = [...snaps, s().currentTime];
      let best = t,
        bd = snapTol;
      for (const p of cand) {
        const d = Math.abs(p - t);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      return best;
    };
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - x0) / s().pxPerSec;
      if (Math.abs(ev.clientX - x0) > 2) moved = true;
      if (!moved) return;
      if (mode === "move") {
        let start = Math.max(0, clip.start + dt);
        const sEnd = snap(start + clip.duration) - clip.duration;
        const sStart = snap(start);
        start = sStart !== start ? sStart : sEnd !== start ? Math.max(0, sEnd) : start;
        let trackId = clip.trackId;
        const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-track-id]");
        const target = el ? base.tracks.find((t) => t.id === el.dataset.trackId) : undefined;
        if (target && compatible(clip, target) && !target.locked) trackId = target.id;
        useEditor.setState({
          project: { ...base, clips: base.clips.map((c) => (c.id === clip.id ? ({ ...c, start, trackId } as Clip) : c)) },
        });
      } else {
        const t = snap(mode === "trim-start" ? clip.start + dt : clipEnd(clip) + dt);
        useEditor.setState({ project: trimClip(base, clip.id, mode === "trim-start" ? "start" : "end", t) });
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved) {
        const p = s().project;
        const c = p.clips.find((x) => x.id === clip.id)!;
        const main = mainTrack(p);
        let next = p;
        if (c.trackId !== main.id && !isFree(p, c.trackId, c.start, clipEnd(c), c.id)) {
          // overlapping on a non-main track → move it to a free track of the same kind
          const kind = p.tracks.find((t) => t.id === c.trackId)!.kind;
          const without = { ...p, clips: p.clips.filter((x) => x.id !== c.id) };
          const r = findTrackFor(without, kind, c.start, clipEnd(c));
          next = { ...r.project, clips: [...r.project.clips, { ...c, trackId: r.trackId } as Clip] };
        }
        if (c.trackId === main.id || clip.trackId === main.id || mode !== "move") next = compactMain(next);
        useEditor.setState({ project: next });
      }
      s().endGesture();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // ---- scrubbing ----
  const scrub = (e: React.PointerEvent) => {
    const el = scrollRef.current!;
    const rect = el.getBoundingClientRect();
    const toT = (cx: number) => (cx - rect.left + el.scrollLeft - headerW) / s().pxPerSec;
    s().setPlaying(false);
    s().setTime(toT(e.clientX));
    const onMove = (ev: PointerEvent) => s().setTime(toT(ev.clientX));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const onDrop = (e: React.DragEvent, track: Track) => {
    e.preventDefault();
    const el = scrollRef.current!;
    const rect = el.getBoundingClientRect();
    const t = Math.max(0, (e.clientX - rect.left + el.scrollLeft - headerW) / s().pxPerSec);
    const assetId = e.dataTransfer.getData("application/x-edity-asset");
    const libId = e.dataTransfer.getData("application/x-edity-library");
    if (libId) {
      const item = findLibraryItem(libId);
      if (item) addLibraryItem(item, t);
      return;
    }
    const asset = s().project.assets.find((a) => a.id === assetId);
    if (!asset) return;
    if (asset.kind === "audio") addAssetToTimeline(asset, t);
    else if (track.kind === "video") addAssetToTimeline(asset);
    else addAssetToTimeline(asset, t, track.kind === "overlay" ? track.id : undefined);
  };

  const toggleTrack = (id: string, key: "muted" | "hidden" | "locked") =>
    s().commit((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, [key]: !t[key] } : t)) }));

  // wheel zoom (ctrl/cmd + wheel)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const st = s();
      st.setPxPerSec(st.pxPerSec * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [s]);

  const fitZoom = () => {
    const el = scrollRef.current;
    if (!el || duration <= 0) return;
    s().setPxPerSec((el.clientWidth - headerW - 24) / duration);
    el.scrollLeft = 0;
  };

  return (
    <div className="flex h-full min-h-0 flex-col border-t border-ed-line bg-ed-panel">
      {/* toolbar */}
      <div className="ed-scroll flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-ed-line px-1.5 sm:gap-1 sm:px-2">
        <IconButton label="ย้อนกลับ (Ctrl+Z)" disabled={!canUndo} onClick={() => s().undo()}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label="ทำซ้ำ (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => s().redo()}>
          <Redo2 size={16} />
        </IconButton>
        <div className="mx-0.5 h-5 w-px shrink-0 bg-ed-line sm:mx-1" />
        <IconButton label="แยกคลิปที่หัวอ่าน (S)" onClick={splitSelectionAtPlayhead}>
          <Scissors size={16} />
        </IconButton>
        <IconButton label="ลบ (Delete)" disabled={!selection.length} onClick={deleteSelection}>
          <Trash2 size={16} />
        </IconButton>
        <IconButton label="ทำสำเนา (Ctrl+D)" disabled={selection.length !== 1} onClick={duplicateSelection}>
          <Copy size={16} />
        </IconButton>
        <div className="mx-0.5 h-5 w-px shrink-0 bg-ed-line sm:mx-1" />
        <IconButton label="แม่เหล็กจัดตำแหน่ง (snap)" active={snapping} onClick={() => s().setSnapping(!snapping)}>
          <Magnet size={16} />
        </IconButton>
        <span className="ml-2 hidden text-[11px] text-ed-muted lg:inline">
          {project.clips.length} ชิ้น · {fmtTime(duration, true)}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          <IconButton label="ซูมออก" onClick={() => s().setPxPerSec(pps / 1.4)}>
            <ZoomOut size={16} />
          </IconButton>
          <input
            aria-label="ซูมไทม์ไลน์"
            type="range"
            min={Math.log(8)}
            max={Math.log(400)}
            step={0.01}
            value={Math.log(pps)}
            onChange={(e) => s().setPxPerSec(Math.exp(parseFloat(e.target.value)))}
            className="ed-range hidden w-24 sm:block md:w-28"
          />
          <IconButton label="ซูมเข้า" onClick={() => s().setPxPerSec(pps * 1.4)}>
            <ZoomIn size={16} />
          </IconButton>
          <button type="button" onClick={fitZoom} className="whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] text-ed-muted hover:bg-white/10 hover:text-white sm:px-2">
            พอดีจอ
          </button>
        </div>
      </div>

      {/* tracks */}
      <div ref={scrollRef} className="ed-scroll relative min-h-0 flex-1 overflow-auto">
        <div style={{ width: contentW + headerW }} className="relative">
          {/* ruler */}
          <div className="sticky top-0 z-20 flex h-6 bg-ed-panel">
            <div className="sticky left-0 z-10 shrink-0 border-r border-ed-line bg-ed-panel" style={{ width: headerW }} />
            <Ruler width={contentW} pps={pps} onPointerDown={scrub} />
          </div>
          {project.tracks.map((track) => {
            const Icon = TRACK_ICON[track.kind];
            return (
              <div key={track.id} className="flex border-b border-ed-line/60" style={{ height: laneH(track) }}>
                <div
                  className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-ed-line bg-ed-panel px-1.5 text-[11px] text-ed-muted sm:px-2"
                  style={{ width: headerW }}
                >
                  <Icon size={14} className="shrink-0" />
                  {!compactHeader && <span className="min-w-0 flex-1 truncate">{track.name}</span>}
                  {track.kind !== "text" && track.kind !== "effect" && (
                    <IconButton label={track.muted ? "เปิดเสียงแทร็ก" : "ปิดเสียงแทร็ก"} className="h-6 min-w-6" onClick={() => toggleTrack(track.id, "muted")}>
                      {track.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    </IconButton>
                  )}
                  {!compactHeader && track.kind !== "audio" && (
                    <IconButton label={track.hidden ? "แสดงแทร็ก" : "ซ่อนแทร็ก"} className="h-6 min-w-6" onClick={() => toggleTrack(track.id, "hidden")}>
                      {track.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                    </IconButton>
                  )}
                  <IconButton label={track.locked ? "ปลดล็อก" : "ล็อกแทร็ก"} className="h-6 min-w-6" onClick={() => toggleTrack(track.id, "locked")}>
                    {track.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </IconButton>
                </div>
                <div
                  data-track-id={track.id}
                  className={cx("relative flex-1", track.kind === "video" && "bg-white/[0.02]")}
                  onPointerDown={(e) => {
                    if (e.target === e.currentTarget) {
                      s().select([]);
                      scrub(e);
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => onDrop(e, track)}
                >
                  {project.clips
                    .filter((c) => c.trackId === track.id)
                    .map((c) => (
                      <ClipView
                        key={c.id}
                        clip={c}
                        project={project}
                        pps={pps}
                        selected={selection.includes(c.id)}
                        signals={"assetId" in c ? signals[c.assetId] : undefined}
                        onDrag={startDrag}
                      />
                    ))}
                  {track.kind === "video" && project.clips.every((c) => c.trackId !== track.id) && (
                    <div className="pointer-events-none absolute inset-y-2 left-2 flex items-center rounded-md border border-dashed border-ed-line px-3 text-[11px] text-ed-muted">
                      ลากวิดีโอจากคลังสื่อมาวางที่นี่ หรือกด “นำเข้า”
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <Playhead scrollRef={scrollRef} headerW={headerW} />
        </div>
      </div>
    </div>
  );
}

function Ruler({ width, pps, onPointerDown }: { width: number; pps: number; onPointerDown: (e: React.PointerEvent) => void }) {
  const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * pps >= 64) ?? 120;
  const ticks = [];
  for (let t = 0; t * pps < width; t += step) ticks.push(t);
  return (
    <div className="relative cursor-text touch-none border-b border-ed-line" style={{ width }} onPointerDown={onPointerDown}>
      {ticks.map((t) => (
        <div key={t} className="absolute top-0 h-full border-l border-ed-line/80 pl-1 text-[10px] leading-6 text-ed-muted" style={{ left: t * pps }}>
          {fmtTime(t)}
        </div>
      ))}
    </div>
  );
}

function Playhead({ scrollRef, headerW }: { scrollRef: React.RefObject<HTMLDivElement | null>; headerW: number }) {
  const t = useEditor((s) => s.currentTime);
  const pps = useEditor((s) => s.pxPerSec);
  const playing = useEditor((s) => s.playing);
  const x = headerW + t * pps;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !playing) return;
    if (x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = x - headerW - 40;
  }, [x, playing, scrollRef, headerW]);
  return (
    <div className="pointer-events-none absolute bottom-0 top-0 z-30" style={{ left: x }}>
      <div className="absolute -left-[5px] top-0 h-3 w-[11px] rounded-b-sm bg-white" />
      <div className="absolute left-0 top-0 h-full w-px bg-white" />
    </div>
  );
}

const ClipView = memo(function ClipView({
  clip,
  project,
  pps,
  selected,
  signals,
  onDrag,
}: {
  clip: Clip;
  project: Project;
  pps: number;
  selected: boolean;
  signals: AssetSignals | "pending" | undefined;
  onDrag: (e: React.PointerEvent, c: Clip, mode: "move" | "trim-start" | "trim-end") => void;
}) {
  const left = clip.start * pps;
  const width = Math.max(4, clip.duration * pps);
  const asset = "assetId" in clip ? project.assets.find((a) => a.id === clip.assetId) : undefined;
  const thumb = clip.type === "video" || clip.type === "image" ? asset?.thumbnail : undefined;
  return (
    <div
      className={cx(
        "group absolute inset-y-1 cursor-grab touch-none overflow-hidden rounded-md ring-1 active:cursor-grabbing",
        clipColor(clip),
        selected && "z-10 ring-2 ring-ed-select",
      )}
      style={{ left, width }}
      onPointerDown={(e) => onDrag(e, clip, "move")}
      title={clip.aiNote ? `AI: ${clip.aiNote}` : undefined}
    >
      {thumb && (
        <div
          className="absolute inset-0 opacity-40"
          style={{ backgroundImage: `url(${thumb})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }}
        />
      )}
      {signals && signals !== "pending" && (clip.type === "video" || clip.type === "audio") && (
        <Waveform signals={signals} from={clip.trimStart} len={clip.duration * clip.speed} width={width} />
      )}
      <div className="relative flex h-full items-start gap-1 px-1.5 pt-0.5 text-[10px] font-medium text-white/90">
        {clip.aiNote && <Sparkles size={10} className="mt-0.5 shrink-0 text-ed-accent" />}
        <span className="truncate">{clipLabel(clip, project)}</span>
      </div>
      <div
        className={cx(
          "absolute inset-y-0 left-0 flex cursor-ew-resize touch-none items-center justify-center transition",
          selected ? "w-3 bg-ed-select/80 lg:w-2" : "w-1.5 bg-white/0 group-hover:bg-white/40",
        )}
        onPointerDown={(e) => onDrag(e, clip, "trim-start")}
      >
        {selected && <span className="h-3.5 w-0.5 rounded-full bg-black/70" />}
      </div>
      <div
        className={cx(
          "absolute inset-y-0 right-0 flex cursor-ew-resize touch-none items-center justify-center transition",
          selected ? "w-3 bg-ed-select/80 lg:w-2" : "w-1.5 bg-white/0 group-hover:bg-white/40",
        )}
        onPointerDown={(e) => onDrag(e, clip, "trim-end")}
      >
        {selected && <span className="h-3.5 w-0.5 rounded-full bg-black/70" />}
      </div>
    </div>
  );
});

function Waveform({ signals, from, len, width }: { signals: AssetSignals; from: number; len: number; width: number }) {
  const path = useMemo(() => {
    const w = Math.min(width, 4000);
    const n = Math.max(2, Math.floor(w / 2));
    let d = "";
    for (let i = 0; i < n; i++) {
      const t = from + (i / n) * len;
      const idx = Math.floor(t * signals.peaksPerSecond);
      const v = signals.peaks[idx] ?? 0;
      const h = Math.max(0.5, v * 16);
      const x = (i / n) * w;
      d += `M${x.toFixed(1)} ${20 - h}V${20 + h}`;
    }
    return { d, w };
  }, [signals, from, len, width]);
  return (
    <svg className="pointer-events-none absolute bottom-0 left-0 opacity-60" width={path.w} height={40} viewBox={`0 0 ${path.w} 40`} preserveAspectRatio="none" style={{ width }}>
      <path d={path.d} stroke="currentColor" strokeWidth={1} className="text-white/70" />
    </svg>
  );
}

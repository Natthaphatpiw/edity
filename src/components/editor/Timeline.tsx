"use client";

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AudioLines,
  Captions,
  ClipboardPaste,
  Copy,
  Crop,
  Eye,
  EyeOff,
  Film,
  Flag,
  FlipHorizontal2,
  FoldHorizontal,
  Image as ImageIcon,
  Layers,
  Lock,
  Magnet,
  MousePointer2,
  Music2,
  Plus,
  Redo2,
  RotateCw,
  Scissors,
  Smile,
  Snowflake,
  Sparkles,
  SquareSplitHorizontal,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditor, type AssetSignals } from "@/lib/editor/store";
import type { Clip, Marker, Project, Track, TrackKind } from "@/lib/editor/types";
import { clipEnd } from "@/lib/editor/types";
import { appendToMain, compactMain, findTrackFor, insertOnMain, isFree, mainCoversTime, mainTrack, projectDuration, removeMarker, shiftTrack, snapPoints, trimClip } from "@/lib/editor/ops";
import { EFFECT_LABELS } from "@/lib/editor/presets";
import { keyTimes, moveKeysAt, removeKeysAt } from "@/lib/editor/keyframes";
import {
  addAssetAsLayer,
  addAssetToTimeline,
  addEmptyTrack,
  addLibraryItem,
  addMarkerAtPlayhead,
  copySelection,
  cutSelection,
  deleteSelection,
  deleteSide,
  duplicateSelection,
  editorApi,
  freezeFrame,
  mirrorSelection,
  openCrop,
  pasteClipboard,
  removeEmptyTrack,
  rotateSelection,
  splitClipAt,
  splitSelectionAtPlayhead,
} from "./actions";
import { IconButton, Kbd, cx, fmtTime, keyLabel, useMod } from "./ui";
import { findAnyLibraryItem } from "@/lib/library/online";

const HEADER_DESKTOP = 136;
const HEADER_COMPACT = 104;
// 41 = a 40px row for the header buttons plus the 1px line under the lane
const laneH = (t: Track) => (t.kind === "video" ? 57 : 41);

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

/** each kind of clip has its own tint AND its own icon, so the timeline reads without relying on colour */
function clipLook(c: Clip): { box: string; label: string; wave: string; icon: typeof Film } {
  switch (c.type) {
    case "video":
      return { box: "bg-n-800 ring-n-900/30", label: "bg-n-900/75 text-white", wave: "text-white/75", icon: Film };
    case "image":
      return { box: "bg-n-700 ring-n-900/30", label: "bg-n-900/75 text-white", wave: "", icon: ImageIcon };
    case "audio":
      return { box: "bg-sky-tint ring-sky-deep/35", label: "text-sky-ink", wave: "text-sky-deep/70", icon: c.role === "music" ? Music2 : AudioLines };
    case "text":
      return { box: "bg-lime-tint ring-lime-deep/45", label: "text-lime-ink", wave: "", icon: c.role === "caption" ? Captions : Type };
    case "sticker":
      return { box: "bg-warn-tint ring-warn/35", label: "text-warn", wave: "", icon: Smile };
    case "effect":
      return { box: "bg-lilac ring-n-400", label: "text-n-800", wave: "", icon: Sparkles };
  }
}

function clipLabel(c: Clip, p: Project) {
  if (c.type === "text") return c.text;
  if (c.type === "sticker") return c.emoji;
  if (c.type === "effect") return EFFECT_LABELS[c.effect] ?? c.effect;
  const a = p.assets.find((x) => "assetId" in c && x.id === c.assetId);
  const speed = (c.type === "video" || c.type === "audio") && c.speed !== 1 ? ` ${c.speed}x` : "";
  return (a?.name ?? c.name ?? "") + speed;
}

/** cut-away side of the playhead: the kept half is a box, the removed half a cross (own glyphs in the icon set's weight) */
function CutSideIcon({ side, size = 16 }: { side: "left" | "right"; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <g transform={side === "right" ? "translate(24 0) scale(-1 1)" : undefined}>
        <path d="M12 3v18" />
        <path d="M12 7h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-7" />
        <path d="m3 9.5 5 5m0-5-5 5" />
      </g>
    </svg>
  );
}

/** the same condition as the `mouse:` styles: without a mouse every target is finger-sized */
const DESKTOP = "(min-width: 56rem) and (pointer: fine)";
const subscribeDesktop = (cb: () => void) => {
  const m = window.matchMedia(DESKTOP);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

interface Menu {
  x: number;
  y: number;
  /** a clip was clicked (it is selected by then); otherwise the empty lane */
  onClip: boolean;
}

export function Timeline() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const pps = useEditor((s) => s.pxPerSec);
  const snapping = useEditor((s) => s.snapping);
  const magnet = useEditor((s) => s.magnet);
  const tool = useEditor((s) => s.tool);
  const signals = useEditor((s) => s.signals);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const notice = useEditor((s) => s.notice);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bladeRef = useRef<HTMLDivElement>(null);
  const [compactHeader, setCompactHeader] = useState(false);
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => true);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [freezing, setFreezing] = useState(false);
  // a picture or video from the media bin is being dragged over the timeline: a "new row" strip opens above the main clip
  const [dragVisual, setDragVisual] = useState(false);
  const [newRowHot, setNewRowHot] = useState(false);
  const [rowMenu, setRowMenu] = useState<{ x: number; y: number } | null>(null);
  const closeRowMenu = useCallback(() => setRowMenu(null), []);
  const rowButtonRef = useRef<HTMLButtonElement>(null);
  const headerW = compactHeader ? HEADER_COMPACT : HEADER_DESKTOP;
  const duration = projectDuration(project);
  const contentW = Math.max((duration + 10) * pps, 600);
  const hasSel = selection.length > 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCompactHeader(el.clientWidth < 640 || !window.matchMedia(DESKTOP).matches));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the feedback line clears itself
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => useEditor.setState((st) => (st.notice === notice ? { notice: null } : {})), 4200);
    return () => clearTimeout(id);
  }, [notice]);

  const s = useEditor.getState;
  const timeAt = (clientX: number) => {
    const el = scrollRef.current!;
    return Math.max(0, (clientX - el.getBoundingClientRect().left + el.scrollLeft - headerW) / s().pxPerSec);
  };

  // ---- dragging clips ----
  const startDrag = (e: React.PointerEvent, clip: Clip, mode: "move" | "trim-start" | "trim-end") => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const st = s();
    const track = st.project.tracks.find((t) => t.id === clip.trackId);
    if (st.tool === "blade") {
      splitClipAt(clip.id, timeAt(e.clientX));
      return;
    }
    const toggle = e.shiftKey || e.metaKey || e.ctrlKey;
    if (toggle && st.selection.includes(clip.id)) {
      st.select(st.selection.filter((id) => id !== clip.id));
      return;
    }
    if (!st.selection.includes(clip.id) || toggle) st.select([clip.id], toggle);
    if (track?.locked) return;
    st.beginGesture();
    const base = st.project;
    const locked = new Set(base.tracks.filter((t) => t.locked).map((t) => t.id));
    // several selected clips move together (and stay on their own tracks)
    const groupIds = mode === "move" ? s().selection.filter((id) => id !== clip.id && !locked.has(base.clips.find((c) => c.id === id)?.trackId ?? "")) : [];
    const group = base.clips.filter((c) => groupIds.includes(c.id));
    const earliest = Math.min(clip.start, ...group.map((c) => c.start));
    const x0 = e.clientX;
    const snaps = snapPoints(base, [clip.id, ...groupIds]);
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
        const delta = Math.max(start - clip.start, -earliest);
        let trackId = clip.trackId;
        if (!group.length) {
          const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-track-id]");
          const target = el ? base.tracks.find((t) => t.id === el.dataset.trackId) : undefined;
          if (target && compatible(clip, target) && !target.locked) trackId = target.id;
        }
        useEditor.setState({
          project: {
            ...base,
            clips: base.clips.map((c) =>
              c.id === clip.id ? ({ ...c, start: clip.start + delta, trackId } as Clip) : groupIds.includes(c.id) ? ({ ...c, start: c.start + delta } as Clip) : c,
            ),
          },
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
        let next = s().project;
        const main = mainTrack(next);
        const movedIds = [clip.id, ...groupIds];
        let touchedMain = clip.trackId === main.id;
        for (const id of movedIds) {
          const c = next.clips.find((x) => x.id === id);
          if (!c) continue;
          if (c.trackId === main.id) {
            touchedMain = true;
            continue;
          }
          if (!isFree(next, c.trackId, c.start, clipEnd(c), c.id)) {
            // landed on another clip of a side track → give it a free track of the same kind
            const kind = next.tracks.find((t) => t.id === c.trackId)!.kind;
            const without = { ...next, clips: next.clips.filter((x) => x.id !== c.id) };
            const r = findTrackFor(without, kind, c.start, clipEnd(c));
            next = { ...r.project, clips: [...r.project.clips, { ...c, trackId: r.trackId } as Clip] };
          }
        }
        if (touchedMain) {
          if (s().magnet) next = compactMain(next);
          else {
            // magnet off: gaps stay, but main-track clips still never overlap; later clips are pushed along
            for (const id of movedIds) {
              const c = next.clips.find((x) => x.id === id);
              if (!c || c.trackId !== main.id || isFree(next, main.id, c.start, clipEnd(c), c.id)) continue;
              if (mode === "trim-end") {
                const after = next.clips.filter((x) => x.trackId === main.id && x.id !== c.id && x.start >= c.start).sort((x, y) => x.start - y.start)[0];
                if (after) next = shiftTrack(next, main.id, after.start, clipEnd(c) - after.start);
                // the trimmed clip itself starts before `after`, so it stays where it is
              } else if (mode === "trim-start") {
                const before = next.clips.filter((x) => x.trackId === main.id && x.id !== c.id && x.start < c.start).sort((x, y) => y.start - x.start)[0];
                if (before) next = shiftTrack(next, main.id, c.start, clipEnd(before) - c.start);
              } else {
                next = insertOnMain({ ...next, clips: next.clips.filter((x) => x.id !== c.id) }, c, c.start);
              }
            }
          }
        }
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
    if (e.button !== 0) return;
    s().setPlaying(false);
    s().setTime(timeAt(e.clientX));
    const onMove = (ev: PointerEvent) => s().setTime(timeAt(ev.clientX));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const draggedAsset = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData("application/x-edity-asset");
    return s().project.assets.find((a) => a.id === id);
  };

  const onDrop = (e: React.DragEvent, track: Track) => {
    e.preventDefault();
    setDragVisual(false);
    const t = timeAt(e.clientX);
    const libId = e.dataTransfer.getData("application/x-edity-library");
    if (libId) {
      const item = findAnyLibraryItem(libId);
      if (item) addLibraryItem(item, t);
      return;
    }
    const asset = draggedAsset(e);
    if (!asset) return;
    if (asset.kind === "audio") addAssetToTimeline(asset, t);
    else if (track.kind === "video") {
      // a picture dropped onto the playing clip goes on a layer above it; past the end of the clip, it joins the main row
      if (asset.kind === "image" && mainCoversTime(s().project, t)) addAssetAsLayer(asset, t);
      else s().commit((p) => appendToMain(p, asset));
    } else addAssetAsLayer(asset, t, { trackId: track.kind === "overlay" ? track.id : undefined });
  };

  const onDropNewRow = (e: React.DragEvent) => {
    e.preventDefault();
    setDragVisual(false);
    setNewRowHot(false);
    const asset = draggedAsset(e);
    if (!asset || asset.kind === "audio") return;
    addAssetAsLayer(asset, timeAt(e.clientX), { newRow: true });
  };

  // the drag can end anywhere (dropped elsewhere, or cancelled with Esc), so the strip closes on any drop or drag end
  useEffect(() => {
    if (!dragVisual) return;
    const end = () => {
      setDragVisual(false);
      setNewRowHot(false);
    };
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, [dragVisual]);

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

  useEffect(() => {
    editorApi.fitTimeline = () => {
      const el = scrollRef.current;
      const st = useEditor.getState();
      const dur = projectDuration(st.project);
      if (!el || dur <= 0) return;
      st.setPxPerSec((el.clientWidth - headerW - 24) / dur);
      el.scrollLeft = 0;
    };
    return () => {
      editorApi.fitTimeline = undefined;
    };
  }, [headerW]);

  const runFreeze = () => {
    if (freezing) return;
    setFreezing(true);
    void freezeFrame()
      .catch(() => s().say("หยุดภาพไม่สำเร็จ ลองอีกครั้ง"))
      .finally(() => setFreezing(false));
  };

  // the blade's guide line follows the pointer without re-rendering the timeline
  const moveBlade = (e: React.PointerEvent) => {
    const line = bladeRef.current;
    const el = scrollRef.current;
    if (!line || !el) return;
    const x = e.clientX - el.getBoundingClientRect().left + el.scrollLeft;
    line.style.transform = `translateX(${x}px)`;
    line.style.opacity = x > headerW ? "1" : "0";
  };

  const openMenu = (e: React.MouseEvent, clip?: Clip) => {
    e.preventDefault();
    e.stopPropagation();
    if (clip && !s().selection.includes(clip.id)) s().select([clip.id]);
    if (!clip) {
      s().select([]);
      s().setTime(timeAt(e.clientX));
    }
    setMenu({ x: e.clientX, y: e.clientY, onClip: !!clip });
  };

  const sep = <div className="mx-0.5 h-5 w-px shrink-0 bg-ed-line sm:mx-1" aria-hidden />;

  return (
    <div className="flex h-full min-h-0 flex-col border-t border-ed-line bg-ed-panel">
      {/* tools */}
      <div className="ed-scroll flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-ed-line px-1.5 sm:px-2 pointer-coarse:h-11" role="toolbar" aria-label="เครื่องมือไทม์ไลน์">
        <IconButton label="เลือกและย้ายคลิป" keys="a" active={tool === "select"} onClick={() => s().setTool("select")}>
          <MousePointer2 size={16} />
        </IconButton>
        <IconButton label="ใบมีด คลิกตรงไหนตัดตรงนั้น" keys="b" active={tool === "blade"} onClick={() => s().setTool(tool === "blade" ? "select" : "blade")}>
          <Scissors size={16} />
        </IconButton>
        {sep}
        <IconButton label="ย้อนกลับ" keys="mod+z" disabled={!canUndo} onClick={() => s().undo()}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label="ทำซ้ำ" keys="mod+shift+z" disabled={!canRedo} onClick={() => s().redo()}>
          <Redo2 size={16} />
        </IconButton>
        {sep}
        <IconButton label="ตัดคลิปที่หัวอ่าน" keys="mod+b" onClick={splitSelectionAtPlayhead}>
          <SquareSplitHorizontal size={16} />
        </IconButton>
        <IconButton label="ตัดทิ้งด้านซ้ายของหัวอ่าน" keys="q" onClick={() => deleteSide("left")}>
          <CutSideIcon side="left" />
        </IconButton>
        <IconButton label="ตัดทิ้งด้านขวาของหัวอ่าน" keys="w" onClick={() => deleteSide("right")}>
          <CutSideIcon side="right" />
        </IconButton>
        <IconButton label="ลบ" keys="Delete" disabled={!hasSel} onClick={deleteSelection}>
          <Trash2 size={16} />
        </IconButton>
        <IconButton label="ทำสำเนา" keys="mod+d" disabled={!hasSel} onClick={duplicateSelection}>
          <Copy size={16} />
        </IconButton>
        {sep}
        <IconButton label="หยุดภาพ 3 วินาทีที่หัวอ่าน" disabled={freezing} onClick={runFreeze}>
          <Snowflake size={16} className={freezing ? "animate-pulse" : undefined} />
        </IconButton>
        <IconButton label="กลับด้านซ้ายขวา" onClick={mirrorSelection}>
          <FlipHorizontal2 size={16} />
        </IconButton>
        <IconButton label="หมุน 90 องศา" onClick={rotateSelection}>
          <RotateCw size={16} />
        </IconButton>
        <IconButton label="ครอปภาพ" onClick={openCrop}>
          <Crop size={16} />
        </IconButton>
        <IconButton label="ปักหมุดที่หัวอ่าน" keys="m" onClick={addMarkerAtPlayhead}>
          <Flag size={16} />
        </IconButton>

        <p className="ml-2 hidden min-w-0 flex-1 truncate text-xs text-ed-muted mouse:block" role="status" aria-live="polite">
          {notice ? <span className="text-ed-text">{notice.text}</span> : `${project.clips.length} ชิ้น ยาว ${fmtTime(duration, true)}`}
        </p>

        <div className="ml-auto flex shrink-0 items-center gap-0.5 pl-1">
          <IconButton label="แทร็กหลักชิดกันเอง ไม่เหลือช่องว่าง" keys="p" active={magnet} onClick={() => s().setMagnet(!magnet)}>
            <FoldHorizontal size={16} />
          </IconButton>
          <IconButton label="ดูดเข้าหาขอบคลิปและหัวอ่าน" keys="n" active={snapping} onClick={() => s().setSnapping(!snapping)}>
            <Magnet size={16} />
          </IconButton>
          {sep}
          <IconButton label="ซูมออก" keys="mod+-" onClick={() => s().setPxPerSec(pps / 1.4)}>
            <ZoomOut size={16} />
          </IconButton>
          <input
            aria-label="ซูมไทม์ไลน์"
            title="ซูมไทม์ไลน์"
            type="range"
            min={Math.log(8)}
            max={Math.log(400)}
            step={0.01}
            value={Math.log(pps)}
            onChange={(e) => s().setPxPerSec(Math.exp(parseFloat(e.target.value)))}
            className="ed-range hidden w-24 cursor-pointer sm:block md:w-28"
          />
          <IconButton label="ซูมเข้า" keys="mod+=" onClick={() => s().setPxPerSec(pps * 1.4)}>
            <ZoomIn size={16} />
          </IconButton>
          <button
            type="button"
            title="ให้ทั้งคลิปพอดีความกว้างจอ (Shift Z)"
            onClick={() => editorApi.fitTimeline?.()}
            className="h-8 whitespace-nowrap rounded-lg px-2 text-xs text-n-700 transition-colors hover:bg-n-100 hover:text-ed-text pointer-coarse:h-11"
          >
            พอดีจอ
          </button>
        </div>
      </div>
      {notice && (
        <p className="shrink-0 truncate border-b border-ed-line bg-ed-panel-2 px-3 py-1.5 text-xs text-ed-text mouse:hidden" role="status" aria-live="polite">
          {notice.text}
        </p>
      )}

      {/* tracks */}
      <div
        ref={scrollRef}
        className={cx("ed-scroll relative min-h-0 flex-1 overflow-auto", tool === "blade" && "cursor-crosshair")}
        onPointerMove={tool === "blade" ? moveBlade : undefined}
        onPointerLeave={() => bladeRef.current && (bladeRef.current.style.opacity = "0")}
        onDragOver={(e) => {
          if (!dragVisual && e.dataTransfer.types.includes("application/x-edity-visual")) setDragVisual(true);
        }}
        onDragLeave={(e) => {
          if (!scrollRef.current?.contains(e.relatedTarget as Node | null)) setDragVisual(false);
        }}
      >
        <div style={{ width: contentW + headerW }} className="relative min-h-full">
          {/* ruler */}
          <div className="sticky top-0 z-20 flex h-6 bg-ed-panel-2 pointer-coarse:h-11">
            <div className="sticky left-0 z-10 shrink-0 border-b border-r border-ed-line bg-ed-panel-2" style={{ width: headerW }}>
              <button
                ref={rowButtonRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={!!rowMenu}
                title="เพิ่มแถว (เลเยอร์) ใหม่ในไทม์ไลน์"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setRowMenu(rowMenu ? null : { x: r.left, y: r.bottom + 4 });
                }}
                className="flex h-full w-full items-center gap-1.5 px-2 text-xs font-medium text-n-700 transition-colors hover:bg-n-100 hover:text-ed-text"
              >
                <Plus size={14} aria-hidden />
                เพิ่มแถว
              </button>
            </div>
            <Ruler width={contentW} pps={pps} markers={project.markers ?? []} onPointerDown={scrub} />
          </div>
          {project.tracks.map((track) => {
            const Icon = TRACK_ICON[track.kind];
            const tb = "h-full min-w-10 rounded-none mouse:h-6 mouse:min-w-6 mouse:rounded-md";
            const empty = track.kind !== "video" && !project.clips.some((c) => c.trackId === track.id);
            const showMute = !empty && (track.kind === "video" || track.kind === "audio" || (track.kind === "overlay" && !compactHeader));
            const showHide = !empty && (track.kind === "text" || track.kind === "effect" || track.kind === "overlay" || (track.kind === "video" && !compactHeader));
            return (
              <Fragment key={track.id}>
                {track.kind === "video" && dragVisual && (
                  <div className="flex border-b border-ed-line" style={{ height: 41 }}>
                    <div
                      className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 border-r border-ed-line bg-ed-panel pl-2 text-xs font-medium text-ed-text"
                      style={{ width: headerW }}
                    >
                      <Plus size={14} className="shrink-0" aria-hidden />
                      <span className="truncate">แถวใหม่</span>
                    </div>
                    <div
                      className={cx(
                        "relative flex flex-1 items-center border-2 border-dashed transition-colors",
                        newRowHot ? "border-lime-deep bg-lime-tint" : "border-n-300 bg-ed-panel-2",
                      )}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!newRowHot) setNewRowHot(true);
                      }}
                      onDragLeave={() => setNewRowHot(false)}
                      onDrop={onDropNewRow}
                    >
                      <span className="pointer-events-none sticky whitespace-nowrap px-2 text-xs text-n-700" style={{ left: headerW }}>
                        วางที่นี่เพื่อสร้างแถวใหม่เหนือคลิปหลัก
                      </span>
                    </div>
                  </div>
                )}
                <div className="flex border-b border-ed-line" style={{ height: laneH(track) }}>
                  <div
                    className="sticky left-0 z-10 flex shrink-0 items-center gap-0.5 border-r border-ed-line bg-ed-panel pl-2 text-xs text-n-700 mouse:pr-1.5"
                    style={{ width: headerW }}
                  >
                    <Icon size={14} className="shrink-0 text-ed-muted" aria-hidden />
                    {compactHeader ? <span className="flex-1" /> : <span className="ml-1 min-w-0 flex-1 truncate">{track.name}</span>}
                    {showMute && (
                      <IconButton label={track.muted ? `เปิดเสียง ${track.name}` : `ปิดเสียง ${track.name}`} active={track.muted} className={tb} onClick={() => toggleTrack(track.id, "muted")}>
                        {track.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      </IconButton>
                    )}
                    {showHide && (
                      <IconButton label={track.hidden ? `แสดง ${track.name}` : `ซ่อน ${track.name}`} active={track.hidden} className={tb} onClick={() => toggleTrack(track.id, "hidden")}>
                        {track.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                      </IconButton>
                    )}
                    {empty && (
                      <IconButton label={`ลบแถวว่าง ${track.name}`} className={tb} onClick={() => removeEmptyTrack(track.id)}>
                        <Trash2 size={14} />
                      </IconButton>
                    )}
                    <IconButton label={track.locked ? `ปลดล็อก ${track.name}` : `ล็อก ${track.name}`} active={track.locked} className={tb} onClick={() => toggleTrack(track.id, "locked")}>
                      {track.locked ? <Lock size={14} /> : <Unlock size={14} />}
                    </IconButton>
                  </div>
                  <div
                    data-track-id={track.id}
                    className={cx("relative flex-1", track.kind === "video" && "bg-ed-panel-2", track.locked && "bg-n-100", track.hidden && "opacity-50")}
                    onPointerDown={(e) => {
                      if (e.target === e.currentTarget) {
                        s().select([]);
                        scrub(e);
                      }
                    }}
                    onContextMenu={(e) => e.target === e.currentTarget && openMenu(e)}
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
                          locked={track.locked}
                          blade={tool === "blade"}
                          signals={"assetId" in c ? signals[c.assetId] : undefined}
                          onDrag={startDrag}
                          onMenu={openMenu}
                          desktop={desktop}
                        />
                      ))}
                    {track.kind === "video" && project.clips.every((c) => c.trackId !== track.id) && (
                      <div className="pointer-events-none absolute inset-y-2 left-2 flex items-center rounded-md border border-dashed border-n-300 px-3 text-xs text-ed-muted">
                        ลากวิดีโอจากคลังสื่อมาวางที่นี่ หรือกด “นำเข้า”
                      </div>
                    )}
                    {empty && (
                      <span className="pointer-events-none sticky top-0 flex h-full w-max items-center whitespace-nowrap px-2 text-xs text-ed-muted" style={{ left: headerW }}>
                        {track.kind === "overlay" ? "แถวว่าง ลากรูปหรือวิดีโอมาวาง" : track.kind === "audio" ? "แถวว่าง ลากเสียงมาวาง" : "แถวว่าง ลากคลิปมาวาง"}
                      </span>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
          <Playhead scrollRef={scrollRef} headerW={headerW} />
          <div ref={bladeRef} aria-hidden className={cx("pointer-events-none absolute bottom-0 left-0 top-10 z-30 w-px bg-ed-select opacity-0 mouse:top-6", tool !== "blade" && "hidden")} />
        </div>
      </div>

      {menu && <ClipMenu menu={menu} onClose={() => setMenu(null)} onFreeze={runFreeze} />}
      {rowMenu && <PopMenu x={rowMenu.x} y={rowMenu.y} label="เพิ่มแถว" items={ADD_ROW_ITEMS} onClose={closeRowMenu} anchor={rowButtonRef} />}
    </div>
  );
}

function Ruler({ width, pps, markers, onPointerDown }: { width: number; pps: number; markers: Marker[]; onPointerDown: (e: React.PointerEvent) => void }) {
  const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * pps >= 64) ?? 120;
  const ticks = [];
  for (let t = 0; t * pps < width; t += step) ticks.push(t);
  return (
    <div className="relative cursor-text touch-none border-b border-ed-line" style={{ width }} onPointerDown={onPointerDown}>
      {ticks.map((t) => (
        <div key={t} className="absolute top-0 h-full border-l border-n-300 pl-1 text-xs leading-10 tabular-nums text-ed-muted mouse:leading-6" style={{ left: t * pps }}>
          {fmtTime(t)}
        </div>
      ))}
      {markers.map((m, i) => (
        <button
          key={m.id}
          type="button"
          aria-label={`หมุด ${m.label || i + 1} ที่ ${fmtTime(m.t, true)}`}
          title={`${m.label || `หมุด ${i + 1}`} ที่ ${fmtTime(m.t, true)} ดับเบิลคลิกเพื่อลบ`}
          className="absolute top-0 grid h-6 w-10 -translate-x-1/2 place-items-center text-sky-deep hover:text-sky-ink pointer-coarse:h-11 mouse:w-5"
          style={{ left: m.t * pps }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => useEditor.getState().setTime(m.t)}
          onDoubleClick={() => useEditor.getState().commit((p) => removeMarker(p, m.id))}
        >
          <Flag size={12} fill="currentColor" />
        </button>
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
      {/* the lime dot is Edity's "you are here" */}
      <div className="absolute -left-[6px] top-0.5 h-[13px] w-[13px] rounded-full border-2 border-ed-text bg-lime" />
      <div className="absolute -left-px top-3 h-full w-0.5 bg-ed-text" />
    </div>
  );
}

const ClipView = memo(function ClipView({
  clip,
  project,
  pps,
  selected,
  locked,
  blade,
  signals,
  onDrag,
  onMenu,
  desktop,
}: {
  clip: Clip;
  project: Project;
  pps: number;
  selected: boolean;
  locked: boolean;
  blade: boolean;
  signals: AssetSignals | "pending" | undefined;
  onDrag: (e: React.PointerEvent, c: Clip, mode: "move" | "trim-start" | "trim-end") => void;
  onMenu: (e: React.MouseEvent, c: Clip) => void;
  desktop: boolean;
}) {
  const left = clip.start * pps;
  const width = Math.max(4, clip.duration * pps);
  const asset = "assetId" in clip ? project.assets.find((a) => a.id === clip.assetId) : undefined;
  const thumb = clip.type === "video" || clip.type === "image" ? asset?.thumbnail : undefined;
  const look = clipLook(clip);
  const Icon = look.icon;
  const dark = clip.type === "video" || clip.type === "image";
  const handle = (edge: "left" | "right") =>
    cx(
      "absolute inset-y-0 flex touch-none items-center justify-center transition-colors",
      edge === "left" ? "left-0" : "right-0",
      blade || locked ? "pointer-events-none" : "cursor-ew-resize",
      selected ? "w-3 bg-ed-select mouse:w-2" : cx("w-1.5", !blade && !locked && (dark ? "group-hover:bg-white/50" : "group-hover:bg-n-900/20")),
    );
  return (
    <>
      <div
        className={cx(
          "group absolute inset-y-1 touch-none overflow-hidden rounded-md ring-1",
          look.box,
          blade ? "cursor-crosshair" : locked ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing",
          locked && "opacity-60",
          selected && "z-10 ring-2 ring-ed-select",
        )}
        style={{ left, width }}
        onPointerDown={(e) => onDrag(e, clip, "move")}
        onContextMenu={(e) => onMenu(e, clip)}
        title={clip.aiNote ? `AI: ${clip.aiNote}` : undefined}
      >
        {thumb && <div className="absolute inset-0 opacity-80" style={{ backgroundImage: `url(${thumb})`, backgroundSize: "auto 100%", backgroundRepeat: "repeat-x" }} />}
        {signals && signals !== "pending" && (clip.type === "video" || clip.type === "audio") && (
          <Waveform signals={signals} from={clip.trimStart} len={clip.duration * clip.speed} width={width} className={look.wave} />
        )}
        <div className={cx("relative m-0.5 inline-flex max-w-[calc(100%-4px)] items-center gap-1 rounded px-1 py-px text-xs font-medium leading-4", look.label)}>
          <Icon size={11} className="shrink-0" aria-hidden />
          {clip.aiNote && <Sparkles size={10} className={cx("shrink-0", dark ? "text-sky" : "text-sky-deep")} aria-label="AI ใส่ให้" />}
          <span className="truncate">{clipLabel(clip, project)}</span>
        </div>
        <div className={handle("left")} onPointerDown={(e) => onDrag(e, clip, "trim-start")}>
          {selected && <span className="h-3.5 w-0.5 rounded-full bg-white" />}
        </div>
        <div className={handle("right")} onPointerDown={(e) => onDrag(e, clip, "trim-end")}>
          {selected && <span className="h-3.5 w-0.5 rounded-full bg-white" />}
        </div>
      </div>
      {/* the diamonds sit in the lane beside the clip, not inside it, so their touch area is not cut to the clip's height */}
      {!blade &&
        keyTimes(clip).map((t, i) => (
          // index keys keep the same button (and its focus) while a key is nudged along the clip
          <KeyDiamond
            key={i}
            clip={clip}
            t={t}
            left={left}
            width={width}
            x={width > 40 ? Math.max(10, Math.min(width - 10, t * pps)) : t * pps}
            locked={locked}
            selected={selected}
            desktop={desktop}
            dark={dark}
            name={clipLabel(clip, project)}
          />
        ))}
    </>
  );
});

/**
 * One keyframe time on a clip. Drag it along the clip to retime every value keyed there; a click
 * (or Enter) puts the playhead on it; the arrow keys nudge it by a frame and Delete removes it.
 *
 * From 1024px every clip's diamonds can be grabbed. Below that a diamond is a 40px target, so only
 * the selected clip's diamonds take touches (the others are marks, and a tap selects the clip).
 */
function KeyDiamond({
  clip,
  t,
  left,
  width,
  x,
  locked,
  selected,
  desktop,
  dark,
  name,
}: {
  clip: Clip;
  t: number;
  /** the clip's left edge and width in the lane, px */
  left: number;
  width: number;
  /** where the diamond is drawn, px from the clip's left edge */
  x: number;
  locked: boolean;
  selected: boolean;
  desktop: boolean;
  dark: boolean;
  name: string;
}) {
  const st = useEditor.getState;
  /** a held arrow key is one gesture (one undo step), measured from where the key was when it was pressed */
  const nudge = useRef<{ base: Project; from: number; frames: number } | null>(null);
  const endNudge = () => {
    if (!nudge.current) return;
    nudge.current = null;
    st().endGesture();
  };
  const edit = (fn: (c: Clip) => Clip) => (p: Project) => ({ ...p, clips: p.clips.map((c) => (c.id === clip.id ? fn(c) : c)) });
  const jump = () => {
    if (!st().selection.includes(clip.id)) st().select([clip.id]);
    st().setTime(clip.start + t);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (e.button !== 0 || locked) return;
    const base = st().project;
    const x0 = e.clientX;
    let moved = false;
    st().beginGesture();
    const onMove = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - x0) > 2) moved = true;
      if (!moved) return;
      let to = t + (ev.clientX - x0) / st().pxPerSec;
      // the playhead pulls a key onto itself when it is close
      const head = st().currentTime - clip.start;
      if (st().snapping && Math.abs(head - to) < 6 / st().pxPerSec) to = head;
      useEditor.setState({ project: edit((c) => ({ ...c, keys: moveKeysAt(c.keys, t, to, c.duration) }))(base) });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      st().endGesture();
      if (!moved) jump();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const frame = 1 / (st().project.fps || 30);
    if (e.key === "Enter" || e.key === " ") jump();
    else if (locked) return;
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (!nudge.current) {
        st().beginGesture();
        nudge.current = { base: st().project, from: t, frames: 0 };
      }
      const n = nudge.current;
      n.frames += e.key === "ArrowLeft" ? -1 : 1;
      // always from the project as it was at the first press, so passing over another key does not swallow it
      useEditor.setState({ project: edit((c) => ({ ...c, keys: moveKeysAt(c.keys, n.from, n.from + n.frames * frame, c.duration) }))(n.base) });
    } else if (e.key === "Delete" || e.key === "Backspace") st().commit(edit((c) => removeKeysAt(c, t)));
    else return;
    // handled here: the editor's own shortcuts for these keys (step a frame, delete the clip) stay out of it
    e.preventDefault();
    e.stopPropagation();
  };
  // the touch area: 24px wide from 1024px, 40px square below; it stays clear of the trim handles when the clip is wide enough
  const hit = desktop ? 24 : 40;
  const handle = desktop ? 8 : selected ? 12 : 6;
  const mark = left + x;
  const centre = width >= hit + handle * 2 ? Math.max(left + handle + hit / 2, Math.min(left + width - handle - hit / 2, mark)) : mark;
  return (
    <button
      type="button"
      aria-label={`คีย์เฟรมที่ ${fmtTime(t, true)} ของ ${name}`}
      title={locked ? "คีย์เฟรม (แทร็กล็อกอยู่)" : "คีย์เฟรม: ลากเพื่อย้าย คลิกเพื่อไปที่จุดนี้"}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => (e.key === "ArrowLeft" || e.key === "ArrowRight") && endNudge()}
      onBlur={endNudge}
      className={cx(
        "group/key absolute bottom-0 z-20 h-8 touch-none pointer-coarse:h-11",
        !desktop && !selected && "pointer-events-none",
        locked ? "cursor-not-allowed" : "cursor-ew-resize",
      )}
      style={{ left: centre - hit / 2, width: hit }}
    >
      <span
        aria-hidden
        className={cx(
          "absolute bottom-2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-sm ring-1 transition-transform group-hover/key:scale-125",
          dark ? "bg-white ring-n-900/70" : "bg-ed-text ring-white",
        )}
        style={{ left: mark - (centre - hit / 2) }}
      />
    </button>
  );
}

function Waveform({ signals, from, len, width, className }: { signals: AssetSignals; from: number; len: number; width: number; className: string }) {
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
    <svg aria-hidden className={cx("pointer-events-none absolute bottom-0 left-0", className)} width={path.w} height={40} viewBox={`0 0 ${path.w} 40`} preserveAspectRatio="none" style={{ width }}>
      <path d={path.d} stroke="currentColor" strokeWidth={1} />
    </svg>
  );
}

/** right-click menu: the same tools as the row above, next to the pointer */
type MenuItem = { label: string; keys?: string; icon: React.ReactNode; run: () => void; disabled?: boolean; danger?: boolean } | "sep";

function ClipMenu({ menu, onClose, onFreeze }: { menu: Menu; onClose: () => void; onFreeze: () => void }) {
  const hasClipboard = useEditor((s) => s.clipboard.length > 0);
  const paste: MenuItem = { label: "วางที่หัวอ่าน", keys: "mod+v", icon: <ClipboardPaste size={15} />, run: pasteClipboard, disabled: !hasClipboard };
  const items: MenuItem[] = menu.onClip
    ? [
        { label: "ตัดคลิปที่หัวอ่าน", keys: "mod+b", icon: <SquareSplitHorizontal size={15} />, run: splitSelectionAtPlayhead },
        { label: "ตัดทิ้งด้านซ้าย", keys: "q", icon: <CutSideIcon side="left" size={15} />, run: () => deleteSide("left") },
        { label: "ตัดทิ้งด้านขวา", keys: "w", icon: <CutSideIcon side="right" size={15} />, run: () => deleteSide("right") },
        "sep",
        { label: "คัดลอก", keys: "mod+c", icon: <Copy size={15} />, run: copySelection },
        { label: "ตัดไปวางที่อื่น", keys: "mod+x", icon: <Scissors size={15} />, run: cutSelection },
        paste,
        { label: "ทำสำเนา", keys: "mod+d", icon: <Layers size={15} />, run: duplicateSelection },
        "sep",
        { label: "หยุดภาพ 3 วินาที", icon: <Snowflake size={15} />, run: onFreeze },
        { label: "กลับด้านซ้ายขวา", icon: <FlipHorizontal2 size={15} />, run: mirrorSelection },
        { label: "หมุน 90 องศา", icon: <RotateCw size={15} />, run: rotateSelection },
        { label: "ครอปภาพ", icon: <Crop size={15} />, run: openCrop },
        "sep",
        { label: "ลบ", keys: "Delete", icon: <Trash2 size={15} />, run: deleteSelection, danger: true },
      ]
    : [paste, { label: "ปักหมุดตรงนี้", keys: "m", icon: <Flag size={15} />, run: addMarkerAtPlayhead }, "sep", ...ADD_ROW_ITEMS];
  return <PopMenu x={menu.x} y={menu.y} label="คำสั่งของคลิป" items={items} onClose={onClose} />;
}

/** the rows (layers) a person can add by hand; the main video row is always there */
const ADD_ROW_ITEMS: MenuItem[] = [
  { label: "เพิ่มแถวภาพหรือวิดีโอซ้อน", icon: <Layers size={15} />, run: () => addEmptyTrack("overlay") },
  { label: "เพิ่มแถวข้อความ", icon: <Type size={15} />, run: () => addEmptyTrack("text") },
  { label: "เพิ่มแถวเสียง", icon: <AudioLines size={15} />, run: () => addEmptyTrack("audio") },
  { label: "เพิ่มแถวเอฟเฟกต์", icon: <Sparkles size={15} />, run: () => addEmptyTrack("effect") },
];

function PopMenu({
  x,
  y,
  label,
  items,
  onClose,
  anchor,
}: {
  x: number;
  y: number;
  label: string;
  items: MenuItem[];
  onClose: () => void;
  /** the button that opens the menu: a press on it toggles the menu itself, so it is not an outside press */
  anchor?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mod = useMod();
  const [pos, setPos] = useState({ x, y });

  // keep the menu inside the window
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [x, y]);

  useEffect(() => {
    const away = (e: Event) => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !anchor?.current?.contains(target)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      // the menu owns the keyboard while it is open, so Esc closes only the menu and no editing shortcut fires behind it
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("wheel", onClose, { passive: true });
    window.addEventListener("resize", onClose);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", onClose);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("keydown", key, true);
    };
  }, [onClose, anchor]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className="fixed z-[60] w-60 rounded-xl border border-ed-line bg-ed-panel p-1 text-sm text-ed-text shadow-lift"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((it, i) =>
        it === "sep" ? (
          <div key={i} className="my-1 h-px bg-ed-line" role="separator" />
        ) : (
          <button
            key={it.label}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            onClick={() => {
              onClose();
              it.run();
            }}
            className={cx(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left outline-none transition-colors hover:bg-n-100 focus-visible:bg-n-100 disabled:opacity-40 disabled:hover:bg-transparent",
              it.danger && "text-bad",
            )}
          >
            <span className={it.danger ? undefined : "text-n-700"}>{it.icon}</span>
            <span className="flex-1">{it.label}</span>
            {it.keys && <Kbd>{keyLabel(it.keys, mod)}</Kbd>}
          </button>
        ),
      )}
    </div>
  );
}

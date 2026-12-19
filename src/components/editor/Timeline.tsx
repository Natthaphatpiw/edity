"use client";

import { CutMarkers } from "./Transitions";
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AudioLines,
  Captions,
  Check,
  ClipboardPaste,
  Copy,
  Crop,
  Replace,
  Eye,
  EyeOff,
  Film,
  Gauge,
  Maximize2,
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
  Rewind,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Smile,
  Snowflake,
  Sparkles,
  SquareSplitHorizontal,
  Trash2,
  Type,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditor, type AssetSignals } from "@/lib/editor/store";
import { cutInto } from "@/lib/editor/transitions";
import type { Clip, Marker, Project, Track, TrackKind } from "@/lib/editor/types";
import { clipEnd } from "@/lib/editor/types";
import { appendToMain, compactMain, findTrackFor, insertOnMain, isFree, mainCoversTime, mainTrack, projectDuration, removeMarker, shiftTrack, snapPoints, sourceTimeAt, trimClip, beatTimes } from "@/lib/editor/ops";
import { EFFECT_LABELS } from "@/lib/editor/presets";
import { keyTimes, moveKeysAt, removeKeysAt } from "@/lib/editor/keyframes";
import { PPS_MAX, PPS_MIN, fmtClock, ppsForStep, ppsToSlider, roundTime, sliderToPps, stepLabel, tickFor } from "@/lib/editor/timescale";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { useFilmstrip, type Filmstrip } from "@/lib/editor/filmstrip";
import {
  addAssetAsLayer,
  addAssetToTimeline,
  addEmptyTrack,
  addLibraryItem,
  addMarkerAtPlayhead,
  copySelection,
  cutSelection,
  deleteSelection,
  detachAudio,
  pickReplacement,
  reverseSelected,
  useWork,
  deleteSide,
  duplicateSelection,
  editorApi,
  freezeFrame,
  mirrorSelection,
  muteSelection,
  openCrop,
  openSpeed,
  pasteClipboard,
  removeEmptyTrack,
  rotateSelection,
  splitClipAt,
  splitSelectionAtPlayhead,
} from "./actions";
import { IconButton, Kbd, cx, fmtTime, keyLabel, useMod } from "./ui";
import { findAnyLibraryItem } from "@/lib/library/online";
import { press } from "@/components/ui/Button";

const HEADER_DESKTOP = 148;
const HEADER_COMPACT = 78;
/** a row and the 4px of air under it: pictures get room for their frames, the rest stay slim */
const laneH = (t: Track) => (t.kind === "video" ? 60 : t.kind === "overlay" ? 44 : 36);

/**
 * Zoomed in far enough a clip is billions of pixels wide, which no browser can lay out. Past this
 * width the scroll area shows a window of the timeline (starting at `origin` seconds) and the window
 * moves along when the scroll comes near one of its edges. Nothing outside the screen is drawn.
 */
const WINDOW_PX = 1_000_000;
const WINDOW_EDGE = 100_000;
/** the drawn range moves in steps of this many pixels, so a scroll does not redraw on every frame */
const VIEW_STEP = 256;
const quant = (px: number) => Math.floor(px / VIEW_STEP) * VIEW_STEP;

/** the part of the timeline that is drawn: px from the window's left edge */
interface Span {
  origin: number;
  x0: number;
  x1: number;
}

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
function clipLook(c: Clip): { box: string; wave: string; icon: typeof Film } {
  switch (c.type) {
    case "video":
      return { box: "bg-n-800", wave: "text-white/80", icon: Film };
    case "image":
      return { box: "bg-n-700", wave: "", icon: ImageIcon };
    case "audio":
      return { box: "bg-tr-sound", wave: "text-sky-deep/45", icon: c.role === "music" ? Music2 : AudioLines };
    case "text":
      return { box: c.role === "caption" ? "bg-tr-caption" : "bg-tr-text", wave: "", icon: c.role === "caption" ? Captions : Type };
    case "sticker":
      return { box: "bg-tr-sticker", wave: "", icon: Smile };
    case "effect":
      return { box: "bg-tr-effect", wave: "", icon: Sparkles };
  }
}

function clipLabel(c: Clip, p: Project) {
  if (c.type === "text") return c.text;
  if (c.type === "sticker") return c.emoji;
  if (c.type === "effect") return EFFECT_LABELS[c.effect] ?? c.effect;
  const a = p.assets.find((x) => "assetId" in c && x.id === c.assetId);
  const speed = (c.type === "video" || c.type === "audio") && (Math.abs(c.speed - 1) > 0.005 || c.speedCurve) ? ` ${+c.speed.toFixed(2)}x${c.speedCurve ? " โค้ง" : ""}` : "";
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
  const [scaleMenu, setScaleMenu] = useState<{ x: number; y: number } | null>(null);
  const closeScaleMenu = useCallback(() => setScaleMenu(null), []);
  const scaleButtonRef = useRef<HTMLButtonElement>(null);
  const headerW = compactHeader ? HEADER_COMPACT : HEADER_DESKTOP;
  const duration = projectDuration(project);
  const totalW = Math.max((duration + 10) * pps, 600);
  const windowed = totalW > WINDOW_PX;
  const contentW = windowed ? WINDOW_PX : totalW;
  const maxOrigin = windowed ? (totalW - WINDOW_PX) / pps : 0;
  const hasSel = selection.length > 0;
  const hasCut = useEditor((s) => !!s.cut && !!cutInto(s.project, s.cut)?.b.transition && cutInto(s.project, s.cut)?.b.transition?.type !== "none");

  /** what React draws: the window's start in seconds, the scroll position in coarse steps, the width of the lanes */
  const [view, setView] = useState({ origin: 0, left: 0, width: 1400 });
  /** the same, exact and always current, for the pointer maths */
  const pos = useRef({ pps, origin: 0, left: 0 });
  /** the scroll position to apply once a moved window is on the page */
  const pendingLeft = useRef<number | null>(null);
  /** the moment that stays under the same pixel through the next zoom; without one, the playhead does */
  const anchor = useRef<{ t: number; x: number } | null>(null);
  /** where the playhead sat through a run of zooms: the browser rounds each scroll, and re-reading it would let the playhead creep */
  const held = useRef<{ t: number; x: number } | null>(null);
  const dragging = useRef<(() => void) | null>(null);
  const span: Span = useMemo(() => ({ origin: view.origin, x0: Math.max(0, view.left - 320), x1: view.left + view.width + VIEW_STEP + 320 }), [view]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setCompactHeader(el.clientWidth < 640 || !window.matchMedia(DESKTOP).matches);
      setView((v) => (v.width === el.clientWidth ? v : { ...v, width: el.clientWidth }));
    });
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
    return Math.max(0, roundTime(pos.current.origin + (clientX - el.getBoundingClientRect().left + el.scrollLeft - headerW) / s().pxPerSec));
  };

  /** scrolls so that `abs` (px from the start of the whole timeline) is at the left edge of the lanes, moving the window if it must */
  const goTo = useCallback(
    (abs: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const laneW = el.clientWidth - headerW;
      const want = Math.max(0, Math.min(abs, totalW - laneW));
      let origin = windowed ? Math.min(pos.current.origin, maxOrigin) : 0;
      const left = want - origin * pps;
      if (windowed && ((left < WINDOW_EDGE && origin > 0) || (left > contentW - laneW - WINDOW_EDGE && origin < maxOrigin))) {
        origin = Math.max(0, Math.min(maxOrigin, (want - WINDOW_PX / 2) / pps));
      }
      const next = Math.max(0, want - origin * pps);
      pos.current.pps = pps;
      if (origin === pos.current.origin) {
        pos.current.left = next;
        el.scrollLeft = next;
      } else pendingLeft.current = next;
      setView((v) => (v.origin === origin && v.left === quant(next) ? v : { ...v, origin, left: quant(next) }));
    },
    [contentW, headerW, maxOrigin, pps, totalW, windowed],
  );

  // the window moved: its new scroll position goes on in the same paint, so nothing jumps
  useLayoutEffect(() => {
    pos.current.origin = view.origin;
    if (pendingLeft.current === null || !scrollRef.current) return;
    scrollRef.current.scrollLeft = pendingLeft.current;
    pos.current.left = pendingLeft.current;
    pendingLeft.current = null;
  }, [view]);

  // a zoom keeps one moment still: the one under the pointer, else the playhead, else the middle of the screen
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const was = pos.current;
    if (!el || (was.pps === pps && was.origin <= maxOrigin)) return;
    const laneW = el.clientWidth - headerW;
    let keep = anchor.current;
    anchor.current = null;
    if (!keep) {
      const t = useEditor.getState().currentTime;
      const seen = (t - was.origin) * was.pps - was.left;
      // the same playhead, only a rounding away from where the last zoom put it: keep that place, not the rounded one
      const x = held.current && held.current.t === t && Math.abs(held.current.x - seen) < 1.5 ? held.current.x : seen;
      keep = x >= 0 && x <= laneW ? { t, x } : { t: was.origin + (was.left + laneW / 2) / was.pps, x: laneW / 2 };
      held.current = keep.t === t ? keep : null;
    } else held.current = null;
    goTo(keep.t * pps - keep.x);
  }, [pps, maxOrigin, headerW, goTo]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || pendingLeft.current !== null || pos.current.pps !== pps) return;
    const left = el.scrollLeft;
    pos.current.left = left;
    const laneW = el.clientWidth - headerW;
    if (windowed && ((left < WINDOW_EDGE && pos.current.origin > 0) || (left > contentW - laneW - WINDOW_EDGE && pos.current.origin < maxOrigin))) goTo(pos.current.origin * pps + left);
    else setView((v) => (v.left === quant(left) ? v : { ...v, left: quant(left) }));
  };

  /** zoom around a point on the screen */
  const zoomAt = useCallback(
    (clientX: number, next: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const st = useEditor.getState();
      const x = Math.max(0, clientX - el.getBoundingClientRect().left - headerW);
      anchor.current = { t: pos.current.origin + (el.scrollLeft + x) / st.pxPerSec, x };
      st.setPxPerSec(next);
      if (useEditor.getState().pxPerSec === st.pxPerSec) anchor.current = null;
    },
    [headerW],
  );

  /** brings a moment back on screen: while playing the playhead starts again at the left, otherwise it comes to the middle */
  const reveal = useCallback(
    (t: number, playing: boolean) => {
      const el = scrollRef.current;
      if (!el || dragging.current) return;
      const laneW = el.clientWidth - headerW;
      const x = (t - pos.current.origin) * pps - el.scrollLeft;
      if (playing ? x > laneW - 40 || x < 0 : x < 0 || x > laneW) goTo(t * pps - (playing ? 40 : laneW / 2));
    },
    [goTo, headerW, pps],
  );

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
      const dt = roundTime((ev.clientX - x0) / s().pxPerSec);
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
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      dragging.current = null;
    };
    const onUp = () => {
      stop();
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
    // a second finger turns the touch into a pinch: the clip goes back to where it was
    dragging.current = () => {
      stop();
      useEditor.setState({ project: base });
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
      dragging.current = null;
    };
    dragging.current = onUp;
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

  // ctrl/cmd + wheel, a trackpad pinch (it arrives as ctrl + wheel) and two fingers on a touch screen all zoom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const step = Math.abs(e.deltaY) < 40 ? e.deltaY * 0.012 : Math.sign(e.deltaY) * 0.34;
      zoomAt(e.clientX, s().pxPerSec * Math.exp(-step));
    };
    let last = 0;
    const spread = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      dragging.current?.();
      last = spread(e);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !last) return;
      e.preventDefault();
      const d = spread(e);
      zoomAt((e.touches[0].clientX + e.touches[1].clientX) / 2, s().pxPerSec * (d / last));
      last = d;
    };
    const onTouchEnd = () => {
      last = 0;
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
  }, [s, zoomAt]);

  useEffect(() => {
    editorApi.fitTimeline = () => {
      const el = scrollRef.current;
      const st = useEditor.getState();
      const dur = projectDuration(st.project);
      if (!el || dur <= 0) return;
      anchor.current = { t: 0, x: 0 };
      st.setPxPerSec((el.clientWidth - headerW - 24) / dur);
      if (useEditor.getState().pxPerSec === st.pxPerSec) {
        anchor.current = null;
        goTo(0);
      }
    };
    return () => {
      editorApi.fitTimeline = undefined;
    };
  }, [goTo, headerW]);

  // a project with many rows opens with its main clip in view: that is the row people cut on
  useEffect(() => {
    const el = scrollRef.current;
    const main = el?.querySelector<HTMLElement>("[data-main-row]");
    if (el && main) el.scrollTop = Math.max(0, main.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom + el.scrollTop + 8);
  }, []);

  const tick = tickFor(pps);
  /** straight to a scale: one labelled tick becomes this long, with the playhead in the middle */
  const showStep = (step: number) => {
    const el = scrollRef.current;
    if (!el) return;
    anchor.current = { t: s().currentTime, x: Math.min((el.clientWidth - headerW) / 2, s().currentTime * ppsForStep(step)) };
    s().setPxPerSec(ppsForStep(step));
  };

  const job = useWork((w) => Object.values(w.jobs)[0]);
  const working = !!job;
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

  const sep = <div className="mx-1 h-5 w-px shrink-0 self-center bg-ed-line undock:hidden" aria-hidden />;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* tools: named pills along the top of the card; on a phone, tiles under the rows where a thumb reaches them */}
      <div
        className="no-scrollbar flex shrink-0 items-stretch gap-1.5 overflow-x-auto px-2.5 pb-2.5 pt-1.5 undock:order-last dock:items-center dock:px-3 dock:pb-1.5 dock:pt-3 short:order-first short:items-center short:px-2 short:py-1.5"
        role="toolbar"
        aria-label="เครื่องมือไทม์ไลน์"
      >
        <span className="flex shrink-0 items-center rounded-full bg-n-100 p-0.5 undock:hidden">
          <IconButton label="เลือกและย้ายคลิป" keys="a" active={tool === "select"} onClick={() => s().setTool("select")}>
            <MousePointer2 size={16} />
          </IconButton>
          <IconButton label="ใบมีด คลิกตรงไหนตัดตรงนั้น" keys="b" active={tool === "blade"} onClick={() => s().setTool(tool === "blade" ? "select" : "blade")}>
            <Scissors size={16} />
          </IconButton>
        </span>
        {/* what opens the settings sheet on a small screen; on a wide one the settings are always beside the player */}
        {hasSel && (
          <span className="contents dock:hidden">
            <Act icon={<SlidersHorizontal />} label="ปรับแต่ง" strong onClick={() => editorApi.openInspector?.()} />
          </span>
        )}
        <Act icon={<SquareSplitHorizontal />} label="แยก" hint="ตัดคลิปที่หัวอ่าน" keys="mod+b" onClick={splitSelectionAtPlayhead} />
        <Act icon={<Trash2 />} label={hasCut && !hasSel ? "เอาทรานสิชันออก" : "ลบ"} keys="Delete" danger disabled={!hasSel && !hasCut} onClick={deleteSelection} />
        <Act icon={<CutSideIcon side="left" />} label="ตัดซ้าย" hint="ตัดทิ้งด้านซ้ายของหัวอ่าน" keys="q" quiet onClick={() => deleteSide("left")} />
        <Act icon={<CutSideIcon side="right" />} label="ตัดขวา" hint="ตัดทิ้งด้านขวาของหัวอ่าน" keys="w" quiet onClick={() => deleteSide("right")} />
        {sep}
        <Act icon={<Copy />} label="ทำสำเนา" keys="mod+d" disabled={!hasSel} onClick={duplicateSelection} />
        <Act icon={<Gauge />} label="ความเร็ว" onClick={openSpeed} />
        <Act icon={<VolumeX />} label="ปิดเสียง" hint="ปิดหรือเปิดเสียงของคลิป" onClick={muteSelection} late />
        <Act icon={<AudioLines />} label="แยกเสียง" hint="แยกเสียงของคลิปวิดีโอลงแถวเสียง" onClick={detachAudio} late />
        <Act icon={<Rewind className={working ? "animate-pulse" : undefined} />} label="ถอยหลัง" hint="เล่นคลิปวิดีโอถอยหลัง" disabled={working} onClick={() => void reverseSelected()} late />
        <Act icon={<Snowflake className={freezing ? "animate-pulse" : undefined} />} label="หยุดภาพ" hint="หยุดภาพ 3 วินาทีที่หัวอ่าน" disabled={freezing} onClick={runFreeze} late />
        <Act icon={<RotateCw />} label="หมุน" hint="หมุน 90 องศา" onClick={rotateSelection} late />
        <Act icon={<FlipHorizontal2 />} label="กลับด้าน" hint="กลับด้านซ้ายขวา" onClick={mirrorSelection} late />
        <Act icon={<Crop />} label="ครอป" hint="ครอปภาพ" onClick={openCrop} late />
        <Act icon={<Flag />} label="ปักหมุด" hint="ปักหมุดที่หัวอ่าน" keys="m" onClick={addMarkerAtPlayhead} late />
        <span className="contents dock:hidden">
          <Act icon={<Scissors />} label="ใบมีด" strong={tool === "blade"} onClick={() => s().setTool(tool === "blade" ? "select" : "blade")} />
          <Act icon={<Magnet />} label="ดูดขอบ" strong={snapping} onClick={() => s().setSnapping(!snapping)} />
          <Act icon={<FoldHorizontal />} label="ชิดกันเอง" strong={magnet} onClick={() => s().setMagnet(!magnet)} />
          <Act icon={<Maximize2 />} label="พอดีจอ" onClick={() => editorApi.fitTimeline?.()} />
        </span>

        <p className="ml-1 hidden min-w-0 flex-1 truncate text-right text-xs text-ed-muted mouse:block" role="status" aria-live="polite">
          {job ? <span className="text-ed-text">{job}</span> : notice ? <span className="text-ed-text">{notice.text}</span> : null}
        </p>

        <div className="ml-auto flex shrink-0 items-center gap-0.5 pl-1 undock:hidden">
          <IconButton label="แทร็กหลักชิดกันเอง ไม่เหลือช่องว่าง" keys="p" active={magnet} onClick={() => s().setMagnet(!magnet)}>
            <FoldHorizontal size={16} />
          </IconButton>
          <IconButton label="ดูดเข้าหาขอบคลิปและหัวอ่าน" keys="n" active={snapping} onClick={() => s().setSnapping(!snapping)}>
            <Magnet size={16} />
          </IconButton>
          {sep}
          <IconButton label="ให้ทั้งคลิปพอดีความกว้างจอ" keys="shift+z" onClick={() => editorApi.fitTimeline?.()}>
            <Maximize2 size={15} />
          </IconButton>
          <IconButton label="ซูมออก" keys="mod+-" disabled={pps <= PPS_MIN} onClick={() => s().setPxPerSec(pps / 1.4)}>
            <ZoomOut size={16} />
          </IconButton>
          <input
            aria-label="ซูมไทม์ไลน์"
            aria-valuetext={`ขีดละ ${stepLabel(tick.step)}`}
            title="ซูมไทม์ไลน์"
            type="range"
            min={0}
            max={1}
            step={0.002}
            value={ppsToSlider(pps)}
            onChange={(e) => s().setPxPerSec(sliderToPps(parseFloat(e.target.value)))}
            className="ed-range hidden w-24 cursor-pointer xl:block xl:w-32"
          />
          <IconButton label="ซูมเข้า" keys="mod+=" disabled={pps >= PPS_MAX} onClick={() => s().setPxPerSec(pps * 1.4)}>
            <ZoomIn size={16} />
          </IconButton>
        </div>
        <button
          ref={scaleButtonRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={!!scaleMenu}
          aria-label={`ความละเอียดของเวลา ตอนนี้ขีดละ ${stepLabel(tick.step)}`}
          title="เลือกความละเอียดของเวลา ละเอียดสุดขีดละ 0.000001 วินาที"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setScaleMenu(scaleMenu ? null : { x: r.right - 224, y: r.bottom + 6 });
          }}
          className="tnum h-9 shrink-0 whitespace-nowrap rounded-full bg-n-100 px-3.5 text-xs text-n-700 transition-colors hover:bg-n-200 hover:text-ed-text undock:hidden"
        >
          ขีดละ {stepLabel(tick.step)}
        </button>
      </div>
      {notice && (
        <p className="shrink-0 truncate px-4 pb-1 text-xs text-ed-text mouse:hidden" role="status" aria-live="polite">
          {notice.text}
        </p>
      )}

      {/* tracks */}
      <div
        ref={scrollRef}
        data-tl-scroll
        onScroll={onScroll}
        className={cx("ed-scroll relative min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-x-contain", tool === "blade" && "cursor-crosshair")}
        onPointerMove={tool === "blade" ? moveBlade : undefined}
        onPointerLeave={() => bladeRef.current && (bladeRef.current.style.opacity = "0")}
        onDragOver={(e) => {
          if (!dragVisual && e.dataTransfer.types.includes("application/x-edity-visual")) setDragVisual(true);
        }}
        onDragLeave={(e) => {
          if (!scrollRef.current?.contains(e.relatedTarget as Node | null)) setDragVisual(false);
        }}
      >
        <div style={{ width: contentW + headerW }} className="relative min-h-full pb-2">
          {/* ruler */}
          <div className="sticky top-0 z-[26] flex h-7 bg-ed-panel pointer-coarse:h-11">
            <div className="sticky left-0 z-10 shrink-0 bg-ed-panel" style={{ width: headerW }}>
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
                className="flex h-full w-full items-center gap-1 rounded-r-full pl-3.5 text-xs text-n-700 transition-colors hover:bg-n-100 hover:text-ed-text"
              >
                <Plus size={14} aria-hidden />
                เพิ่มแถว
              </button>
            </div>
            <Ruler width={contentW} pps={pps} span={span} markers={project.markers ?? []} onPointerDown={scrub} />
          </div>
          {project.tracks.map((track) => {
            const tb = "h-full min-w-8 rounded-lg mouse:h-7 mouse:min-w-6 mouse:px-0.5";
            const empty = track.kind !== "video" && !project.clips.some((c) => c.trackId === track.id);
            const showMute = !empty && (track.kind === "video" || track.kind === "audio" || (track.kind === "overlay" && !compactHeader));
            const showHide = !empty && (track.kind === "text" || track.kind === "effect" || track.kind === "overlay" || (track.kind === "video" && !compactHeader));
            return (
              <Fragment key={track.id}>
                {track.kind === "video" && dragVisual && (
                  <div className="flex pb-1" style={{ height: 44 }}>
                    <div className="sticky left-0 z-[25] flex shrink-0 items-center gap-1 bg-ed-panel pl-3.5 text-xs font-medium text-ed-text" style={{ width: headerW }}>
                      <Plus size={14} className="shrink-0" aria-hidden />
                      <span className="truncate">แถวใหม่</span>
                    </div>
                    <div
                      className={cx(
                        "relative flex flex-1 items-center rounded-xl border-2 border-dashed transition-colors",
                        newRowHot ? "border-ed-text bg-note-sky" : "border-n-300 bg-ed-panel-2",
                      )}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!newRowHot) setNewRowHot(true);
                      }}
                      onDragLeave={() => setNewRowHot(false)}
                      onDrop={onDropNewRow}
                    >
                      <span className="pointer-events-none sticky whitespace-nowrap px-3 text-xs text-n-700" style={{ left: headerW }}>
                        วางที่นี่เพื่อสร้างแถวใหม่เหนือคลิปหลัก
                      </span>
                    </div>
                  </div>
                )}
                <div className="flex pb-1" style={{ height: laneH(track) + 4 }} data-main-row={track.kind === "video" || undefined}>
                  <div className="sticky left-0 z-[25] flex shrink-0 items-center bg-ed-panel pl-3.5 pr-1.5 text-xs text-ed-muted" style={{ width: headerW }}>
                    <span className="min-w-0 flex-1 truncate" title={track.name}>
                      <Duo name={TRACK_DUO[track.kind]} size={20} />
                      <span className="sr-only">{track.name}</span>
                    </span>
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
                    {!compactHeader && (
                      <IconButton label={track.locked ? `ปลดล็อก ${track.name}` : `ล็อก ${track.name}`} active={track.locked} className={tb} onClick={() => toggleTrack(track.id, "locked")}>
                        {track.locked ? <Lock size={14} /> : <Unlock size={14} />}
                      </IconButton>
                    )}
                  </div>
                  <div
                    data-track-id={track.id}
                    className={cx("relative flex-1 rounded-xl", track.kind === "video" ? "bg-n-100" : "bg-n-50", track.locked && "bg-n-200/70", track.hidden && "opacity-50")}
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
                          span={span}
                          height={laneH(track)}
                          labelAt={headerW + 4}
                          selected={selection.includes(c.id)}
                          locked={track.locked}
                          blade={tool === "blade"}
                          signals={"assetId" in c ? signals[c.assetId] : undefined}
                          onDrag={startDrag}
                          onMenu={openMenu}
                          desktop={desktop}
                        />
                      ))}
                    <CutMarkers track={track} project={project} pps={pps} origin={span.origin} x0={span.x0} x1={span.x1} height={laneH(track)} />
                    {track.kind === "video" && project.clips.every((c) => c.trackId !== track.id) && (
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center px-4 text-xs text-ed-muted">ลากวิดีโอจากคลังสื่อมาวางที่นี่ หรือกด “เพิ่มคลิป”</div>
                    )}
                    {empty && (
                      <span className="pointer-events-none sticky top-0 flex h-full w-max items-center whitespace-nowrap px-3 text-xs text-ed-muted" style={{ left: headerW }}>
                        {track.kind === "overlay" ? "แถวว่าง ลากรูปหรือวิดีโอมาวาง" : track.kind === "audio" ? "แถวว่าง ลากเสียงมาวาง" : "แถวว่าง ลากคลิปมาวาง"}
                      </span>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
          <Playhead origin={view.origin} width={contentW} headerW={headerW} onReveal={reveal} />
          <div ref={bladeRef} aria-hidden className={cx("pointer-events-none absolute bottom-0 left-0 top-7 z-30 w-px bg-ed-text opacity-0", tool !== "blade" && "hidden")} />
        </div>
      </div>

      {menu && <ClipMenu menu={menu} onClose={() => setMenu(null)} onFreeze={runFreeze} />}
      {rowMenu && <PopMenu x={rowMenu.x} y={rowMenu.y} label="เพิ่มแถว" items={ADD_ROW_ITEMS} onClose={closeRowMenu} anchor={rowButtonRef} />}
      {scaleMenu && (
        <PopMenu
          x={scaleMenu.x}
          y={scaleMenu.y}
          label="ความละเอียดของเวลา"
          items={SCALES.map((step) => ({
            label: `ขีดละ ${stepLabel(step)}`,
            icon: step === tick.step ? <Check size={15} /> : <span className="block w-[15px]" />,
            run: () => showStep(step),
          }))}
          onClose={closeScaleMenu}
          anchor={scaleButtonRef}
        />
      )}
    </div>
  );
}

/** the scales a person can jump to without sliding there */
const SCALES = [1, 0.1, 0.01, 0.001, 0.0001, 0.00001, 0.000001];

const TRACK_DUO: Record<TrackKind, DuoName> = { video: "video", overlay: "overlay", text: "text", audio: "music", effect: "effects" };

/**
 * One timeline tool: a named pill on a wide screen, a tile with its name under it on a phone.
 * `quiet` tools are icons only on a wide screen, `late` ones show their name when there is room for it.
 */
function Act({
  icon,
  label,
  hint,
  keys,
  danger,
  strong,
  quiet,
  late,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ReactElement; label: string; hint?: string; keys?: string; danger?: boolean; strong?: boolean; quiet?: boolean; late?: boolean }) {
  const mod = useMod();
  // the written word comes first, so saying it aloud works too
  const name = hint ? `${label} ${hint}` : label;
  return (
    <button
      type="button"
      aria-label={name}
      title={keys ? `${name} (${keyLabel(keys, mod)})` : name}
      className={cx(
        press,
        "inline-flex shrink-0 items-center justify-center disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-5 dock:[&_svg]:size-4 short:[&_svg]:size-4",
        "h-15 min-w-17 flex-col gap-1 rounded-2xl px-2 text-xs dock:h-9 dock:min-w-9 dock:flex-row dock:gap-1.5 dock:rounded-full dock:text-sm short:h-11 short:min-w-11 short:flex-row short:rounded-full",
        quiet ? "dock:px-0" : late ? "dock:px-2.5 dock:2xl:px-3.5" : "dock:px-2.5 dock:xl:px-3.5",
        danger ? "bg-bad-tint text-bad hover:bg-bad/15" : strong ? "bg-ed-text text-white hover:bg-n-700" : "bg-n-100 text-ed-text hover:bg-n-200",
      )}
      {...rest}
    >
      {icon}
      <span className={cx("whitespace-nowrap short:hidden", quiet ? "dock:hidden" : late ? "dock:hidden dock:2xl:inline" : "dock:hidden dock:xl:inline")}>{label}</span>
    </button>
  );
}

function Ruler({ width, pps, span, markers, onPointerDown }: { width: number; pps: number; span: Span; markers: Marker[]; onPointerDown: (e: React.PointerEvent) => void }) {
  const { step, minor, decimals } = tickFor(pps);
  const at = (t: number) => (t - span.origin) * pps;
  const first = Math.max(0, Math.floor((span.origin + span.x0 / pps) / step));
  const last = Math.ceil((span.origin + Math.min(span.x1, width) / pps) / step);
  const ticks: number[] = [];
  for (let i = first; i <= last; i++) ticks.push(i * step);
  const small = (step * pps) / minor;
  return (
    <div className="relative cursor-text touch-none" style={{ width }} onPointerDown={onPointerDown}>
      {ticks.map((t) => (
        <div key={Math.round(t / step)} className="pointer-events-none absolute bottom-0 h-2.5 border-l border-n-400" style={{ left: at(t) }}>
          {minor > 1 &&
            Array.from({ length: minor - 1 }, (_, i) => <span key={i} className="absolute bottom-0 h-1 w-px bg-n-300" style={{ left: (i + 1) * small }} />)}
          <span className="tnum absolute bottom-0.5 left-1 whitespace-nowrap text-xs leading-none text-ed-muted">{fmtClock(t, decimals)}</span>
        </div>
      ))}
      {markers.map((m, i) => {
        const x = at(m.t);
        if (x < span.x0 || x > span.x1) return null;
        return (
          <button
            key={m.id}
            type="button"
            aria-label={`หมุด ${m.label || i + 1} ที่ ${fmtTime(m.t, true)}`}
            title={`${m.label || `หมุด ${i + 1}`} ที่ ${fmtTime(m.t, true)} ดับเบิลคลิกเพื่อลบ`}
            className="absolute top-0 grid h-full w-10 -translate-x-1/2 place-items-center text-sky-deep hover:text-sky-ink mouse:w-5"
            style={{ left: x }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => useEditor.getState().setTime(m.t)}
            onDoubleClick={() => useEditor.getState().commit((p) => removeMarker(p, m.id))}
          >
            <Flag size={12} fill="currentColor" />
          </button>
        );
      })}
    </div>
  );
}

function Playhead({ origin, width, headerW, onReveal }: { origin: number; width: number; headerW: number; onReveal: (t: number, playing: boolean) => void }) {
  const t = useEditor((s) => s.currentTime);
  const pps = useEditor((s) => s.pxPerSec);
  const playing = useEditor((s) => s.playing);
  const x = (t - origin) * pps;
  // the view follows the playhead when it moves (playing, a jump, a step), never when only the zoom changes
  const was = useRef(t);
  useEffect(() => {
    if (was.current === t) return;
    was.current = t;
    onReveal(t, playing);
  }, [t, playing, onReveal]);
  // scrolled off to the left it would run over the row names: put it out of sight there
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = line.current?.closest<HTMLElement>("[data-tl-scroll]");
    if (!el) return;
    const look = () => line.current && (line.current.style.visibility = x < el.scrollLeft - 1 ? "hidden" : "visible");
    look();
    el.addEventListener("scroll", look, { passive: true });
    return () => el.removeEventListener("scroll", look);
  }, [x]);
  if (x < 0 || x > width) return null;
  return (
    <div ref={line} className="pointer-events-none absolute bottom-0 top-0 z-30" style={{ left: headerW + x }}>
      <div className="absolute -left-[5px] top-1.5 h-4 w-[11px] rounded-[4px] bg-ed-text" />
      <div className="absolute -left-px bottom-0 top-4 w-0.5 rounded-full bg-ed-text ring-1 ring-white/80" />
    </div>
  );
}

/** a length people can read at a glance: "4 วิ", "4.25 วิ" */
const lengthLabel = (d: number) => `${+d.toFixed(2)} วิ`;

const ClipView = memo(function ClipView({
  clip,
  project,
  pps,
  span,
  height,
  labelAt,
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
  span: Span;
  height: number;
  /** where the name sticks when the clip's start is scrolled out of view, px from the left of the scroll area */
  labelAt: number;
  selected: boolean;
  locked: boolean;
  blade: boolean;
  signals: AssetSignals | "pending" | undefined;
  onDrag: (e: React.PointerEvent, c: Clip, mode: "move" | "trim-start" | "trim-end") => void;
  onMenu: (e: React.MouseEvent, c: Clip) => void;
  desktop: boolean;
}) {
  const asset = "assetId" in clip ? project.assets.find((a) => a.id === clip.assetId) : undefined;
  const gap = asset?.source === "upload" && !asset.url;
  const strip = useFilmstrip(clip.type === "video" && !gap ? asset : undefined);
  // where the whole clip lies, and the part of it that is drawn
  const from = (clip.start - span.origin) * pps;
  const full = Math.max(4, clip.duration * pps);
  const left = Math.max(from, span.x0);
  const right = Math.min(from + full, span.x1);
  if (right < span.x0 || left > span.x1) return null;
  const width = Math.max(4, right - left);
  const startsHere = left === from;
  const endsHere = right === from + full;
  const look = clipLook(clip);
  const Icon = look.icon;
  const dark = clip.type === "video" || clip.type === "image";
  const handle = (edge: "left" | "right") =>
    cx(
      "absolute inset-y-0 z-10 flex touch-none items-center justify-center transition-colors",
      edge === "left" ? "left-0" : "right-0",
      blade || locked ? "pointer-events-none" : "cursor-ew-resize",
      selected ? "w-4 bg-lime mouse:w-3" : cx("w-2", !blade && !locked && (dark ? "group-hover:bg-white/60" : "group-hover:bg-n-900/15")),
    );
  return (
    <>
      <div
        className={cx(
          "group absolute inset-y-0 touch-none overflow-clip",
          look.box,
          startsHere && "rounded-l-xl",
          endsHere && "rounded-r-xl",
          blade ? "cursor-crosshair" : locked ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing",
          locked && "opacity-60",
          selected && "z-10 ring-2 ring-lime",
        )}
        style={{ left, width }}
        onPointerDown={(e) => onDrag(e, clip, "move")}
        onContextMenu={(e) => onMenu(e, clip)}
        title={clip.aiNote ? `น้อง Edity ใส่ให้: ${clip.aiNote}` : undefined}
      >
        {gap && <span aria-hidden className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(135deg,var(--color-n-300)_0_8px,var(--color-n-200)_8px_16px)]" />}
        {dark && asset && !gap && (
          <Frames
            strip={strip}
            thumb={asset.thumbnail ?? (asset.kind === "image" ? asset.url : undefined)}
            ratio={strip?.ratio ?? (asset.width && asset.height ? asset.width / asset.height : 9 / 16)}
            from={from - left}
            width={width}
            height={height}
            sourceAt={(px) => (clip.type === "video" ? sourceTimeAt(clip, clip.start + px / pps) : 0)}
          />
        )}
        {signals && signals !== "pending" && (clip.type === "video" || clip.type === "audio") && (
          <Waveform signals={signals} from={clip.trimStart + ((left - from) / pps) * clip.speed} len={(width / pps) * clip.speed} width={width} over={dark} className={look.wave} />
        )}
        {clip.type === "audio" && clip.beats?.length ? <BeatDots times={beatTimes(clip)} pps={pps} origin={span.origin} left={left} width={width} /> : null}
        <div className={cx("pointer-events-none relative flex h-full", dark ? "items-start" : "items-center")}>
          <div
            className={cx(
              "sticky inline-flex max-w-full items-center gap-1.5 text-xs leading-4 text-ed-text",
              dark ? "m-1 max-w-[calc(100%-8px)] rounded-md bg-n-900/70 px-1.5 py-0.5 text-white" : selected ? "pl-5 pr-4" : "px-3",
            )}
            style={{ left: labelAt }}
          >
            <Icon size={dark ? 11 : 14} className="shrink-0" aria-hidden />
            {/* the same mark the phones draw: a small sky dot, named for screen readers */}
            {clip.aiNote && (
              <span className={cx("size-1.5 shrink-0 rounded-full", dark ? "bg-sky" : "bg-sky-deep")}>
                <span className="sr-only">น้อง Edity ใส่ให้</span>
              </span>
            )}
            <span className="truncate">{gap ? `ขาดไฟล์ ${clipLabel(clip, project)}` : clipLabel(clip, project)}</span>
          </div>
        </div>
        {selected && width > 96 && (
          <span className="tnum pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg bg-ed-text px-2 py-0.5 text-xs font-medium text-white">{lengthLabel(clip.duration)}</span>
        )}
        {startsHere && (
          <div className={handle("left")} onPointerDown={(e) => onDrag(e, clip, "trim-start")}>
            {selected && <span className="h-4 w-0.5 rounded-full bg-ed-text/70" />}
          </div>
        )}
        {endsHere && (
          <div className={handle("right")} onPointerDown={(e) => onDrag(e, clip, "trim-end")}>
            {selected && <span className="h-4 w-0.5 rounded-full bg-ed-text/70" />}
          </div>
        )}
      </div>
      {/* the diamonds sit in the lane beside the clip, not inside it, so their touch area is not cut to the clip's height */}
      {!blade &&
        keyTimes(clip).map((t, i) => {
          const x = full > 40 ? Math.max(10, Math.min(full - 10, t * pps)) : t * pps;
          if (from + x < span.x0 || from + x > span.x1) return null;
          return (
            // index keys keep the same button (and its focus) while a key is nudged along the clip
            <KeyDiamond key={i} clip={clip} t={t} left={from} width={full} x={x} locked={locked} selected={selected} desktop={desktop} dark={dark} name={clipLabel(clip, project)} />
          );
        })}
    </>
  );
});

/** the pictures of a clip, side by side: each one is the frame of its own moment (or the one thumbnail, while the frames are being read) */
function Frames({
  strip,
  thumb,
  ratio,
  from,
  width,
  height,
  sourceAt,
}: {
  strip: Filmstrip | undefined;
  thumb: string | undefined;
  ratio: number;
  /** the clip's real start, px from the drawn part's left edge (0 or less) */
  from: number;
  width: number;
  height: number;
  sourceAt: (px: number) => number;
}) {
  if (!strip && !thumb) return null;
  const w = Math.max(24, height * ratio);
  const first = Math.floor(-from / w);
  const n = Math.ceil((width - (from + first * w)) / w);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: Math.min(n, 240) }, (_, i) => {
        const k = first + i;
        const frame = strip ? Math.max(0, Math.min(strip.count - 1, Math.floor((sourceAt((k + 0.5) * w) / strip.duration) * strip.count))) : 0;
        return (
          <span
            key={k}
            className="absolute inset-y-0 bg-no-repeat"
            style={{
              left: from + k * w,
              width: w + 0.5,
              backgroundImage: `url(${strip?.url ?? thumb})`,
              backgroundSize: strip ? `${strip.count * w}px 100%` : "cover",
              backgroundPosition: strip ? `${-frame * w}px 0` : "center",
            }}
          />
        );
      })}
    </div>
  );
}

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
      let to = roundTime(t + (ev.clientX - x0) / st().pxPerSec);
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

/** loudness along the drawn part of the clip. Between two measured peaks the line is drawn straight, so it stays smooth up close */
/** the beats found in a sound clip, as dots along its lower edge; zoomed far out, only every second or fourth is drawn */
function BeatDots({ times, pps, origin, left, width }: { times: number[]; pps: number; origin: number; left: number; width: number }) {
  const gap = times.length > 1 ? ((times[times.length - 1] - times[0]) / (times.length - 1)) * pps : 99;
  const every = gap >= 7 ? 1 : gap >= 3.5 ? 2 : gap >= 1.75 ? 4 : 8;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0.5 h-1.5">
      {times.map((t, i) => {
        const x = (t - origin) * pps - left;
        if (i % every || x < 0 || x > width) return null;
        return <span key={i} className="absolute top-0 size-1.5 -translate-x-1/2 rounded-full bg-lime ring-1 ring-ed-text/60" style={{ left: x }} />;
      })}
    </span>
  );
}

function Waveform({ signals, from, len, width, over, className }: { signals: AssetSignals; from: number; len: number; width: number; over: boolean; className: string }) {
  const path = useMemo(() => {
    const n = Math.max(2, Math.floor(width / 2));
    let d = "";
    for (let i = 0; i < n; i++) {
      const at = (from + (i / n) * len) * signals.peaksPerSecond;
      const k = Math.floor(at);
      const a = signals.peaks[k] ?? 0;
      const v = a + ((signals.peaks[k + 1] ?? a) - a) * (at - k);
      const h = Math.max(0.5, v * (over ? 9 : 15));
      d += `M${((i / n) * width).toFixed(1)} ${20 - h}V${20 + h}`;
    }
    return d;
  }, [signals, from, len, width, over]);
  return (
    <svg aria-hidden className={cx("pointer-events-none absolute left-0", over ? "-bottom-2 [filter:drop-shadow(0_0_1px_rgb(0_0_0/0.6))]" : "bottom-0", className)} width={width} height={40} viewBox={`0 0 ${width} 40`}>
      <path d={path} stroke="currentColor" strokeWidth={1} />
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
        { label: "แทนที่ด้วยไฟล์อื่น", icon: <Replace size={15} />, run: pickReplacement },
        { label: "แยกเสียงออกเป็นคลิป", icon: <AudioLines size={15} />, run: detachAudio },
        { label: "เล่นถอยหลัง", icon: <Rewind size={15} />, run: () => void reverseSelected() },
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
      className="fixed z-[60] w-60 rounded-2xl border border-line-2 bg-ed-panel p-1.5 text-sm text-ed-text shadow-lift"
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
              "flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left pointer-coarse:min-h-11 outline-none transition-colors hover:bg-n-100 focus-visible:bg-n-100 disabled:opacity-40 disabled:hover:bg-transparent",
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

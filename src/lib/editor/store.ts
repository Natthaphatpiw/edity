"use client";

import { create } from "zustand";
import type { Clip, Project } from "./types";
import { createProject, projectDuration } from "./ops";
import { clampPps } from "./timescale";

const HISTORY_LIMIT = 120;

/** the timeline pointer: pick and move clips, or cut wherever you click */
export type TimelineTool = "select" | "blade";

/** inspector tab ids; each clip kind shows the ones that apply to it */
export type InspectorTab = "basic" | "text" | "audio" | "speed" | "animation" | "adjust";

export interface AssetSignals {
  /** silent intervals in SOURCE seconds */
  silences: { start: number; end: number }[];
  /** normalized peaks, `peaksPerSecond` values per second */
  peaks: number[];
  peaksPerSecond: number;
  /** speech-ish loudness (dBFS) median of non-silent windows */
  loudnessDb: number;
  noiseFloorDb: number;
  /** max sample peak (dBFS) */
  peakDb?: number;
  /** set when the source file itself appears silent or abnormally quiet */
  audioIssue?: "no-audio" | "too-quiet";
}

interface EditorState {
  project: Project;
  past: Project[];
  future: Project[];
  /** snapshot taken at the start of a drag gesture */
  gestureBase: Project | null;

  selection: string[];
  /** the cut whose transition is being chosen: the id of the clip that comes in there (a cut and clips are never selected together) */
  cut: string | null;
  /** playback started to show one moment stops by itself here (timeline seconds) */
  playUntil: number | null;
  /** where the playhead returns once a short look ends; null leaves it where the look stopped */
  playBack: number | null;
  currentTime: number;
  playing: boolean;
  pxPerSec: number;
  snapping: boolean;
  /** main-track magnet: clips on the main track close up after a cut, delete or move */
  magnet: boolean;
  tool: TimelineTool;
  inspectorTab: InspectorTab;
  /** clips copied with copy / cut, pasted at the playhead */
  clipboard: Clip[];
  shortcutsOpen: boolean;
  /** the crop controls of the selected picture are open */
  cropOpen: boolean;
  /** id of the clip whose green-screen colour is being picked from the picture (the next click on the preview sets it) */
  pickColor: string | null;
  /** one short line of feedback under the timeline tools (what just happened, or why nothing did) */
  notice: { text: string; at: number } | null;
  signals: Record<string, AssetSignals | "pending">;
  exportOpen: boolean;

  /** apply a change as one undoable step */
  commit: (fn: (p: Project) => Project, opts?: { select?: string[] }) => void;
  /** live update during a gesture (not recorded until endGesture) */
  beginGesture: () => void;
  live: (fn: (p: Project) => Project) => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  replaceProject: (p: Project) => void;

  select: (ids: string[], additive?: boolean) => void;
  selectCut: (clipId: string | null) => void;
  /** plays from `from` and stops at `to` */
  playRange: (from: number, to: number, back?: number) => void;
  setTime: (t: number) => void;
  setPlaying: (v: boolean) => void;
  setPxPerSec: (v: number) => void;
  setSnapping: (v: boolean) => void;
  setMagnet: (v: boolean) => void;
  setTool: (t: TimelineTool) => void;
  setInspectorTab: (t: InspectorTab) => void;
  setClipboard: (clips: Clip[]) => void;
  setShortcutsOpen: (v: boolean) => void;
  say: (text: string) => void;
  setSignals: (assetId: string, s: AssetSignals | "pending") => void;
  setExportOpen: (v: boolean) => void;
}

export const useEditor = create<EditorState>((set, get) => ({
  project: createProject("โปรเจกต์ใหม่", true),
  past: [],
  future: [],
  gestureBase: null,
  selection: [],
  cut: null,
  playUntil: null,
  playBack: null,
  currentTime: 0,
  playing: false,
  pxPerSec: 60,
  snapping: true,
  magnet: true,
  tool: "select",
  inspectorTab: "basic",
  clipboard: [],
  shortcutsOpen: false,
  cropOpen: false,
  pickColor: null,
  notice: null,
  signals: {},
  exportOpen: false,

  commit: (fn, opts) => {
    const prev = get().project;
    const next = fn(prev);
    if (next === prev) return;
    set((s) => ({
      project: next,
      past: [...s.past, prev].slice(-HISTORY_LIMIT),
      future: [],
      selection: opts?.select ?? s.selection.filter((id) => next.clips.some((c) => c.id === id)),
    }));
  },
  beginGesture: () => set((s) => ({ gestureBase: s.project })),
  live: (fn) => set((s) => ({ project: fn(s.project) })),
  endGesture: () =>
    set((s) => {
      if (!s.gestureBase || s.gestureBase === s.project) return { gestureBase: null };
      return { gestureBase: null, past: [...s.past, s.gestureBase].slice(-HISTORY_LIMIT), future: [] };
    }),
  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return {};
      return { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], selection: [] };
    }),
  redo: () =>
    set((s) => {
      const next = s.future[0];
      if (!next) return {};
      return { project: next, future: s.future.slice(1), past: [...s.past, s.project], selection: [] };
    }),
  replaceProject: (p) => set({ project: p, past: [], future: [], selection: [], cut: null, currentTime: 0 }),

  select: (ids, additive) =>
    set((s) => ({ selection: additive ? [...new Set([...s.selection, ...ids])] : ids, cut: ids.length || additive ? null : s.cut })),
  selectCut: (clipId) => set(clipId ? { cut: clipId, selection: [] } : { cut: null }),
  playRange: (from, to, back) => set({ currentTime: Math.max(0, from), playUntil: to, playBack: back ?? null, playing: true }),
  setTime: (t) => set((s) => ({ currentTime: Math.max(0, Math.min(t, Math.max(projectDuration(s.project), 0))) })),
  setPlaying: (v) => set({ playing: v, playUntil: null, playBack: null }),
  setPxPerSec: (v) => set({ pxPerSec: clampPps(v) }),
  setSnapping: (v) => set({ snapping: v }),
  setMagnet: (v) => set({ magnet: v }),
  setTool: (t) => set({ tool: t }),
  setInspectorTab: (t) => set({ inspectorTab: t }),
  setClipboard: (clips) => set({ clipboard: clips }),
  setShortcutsOpen: (v) => set({ shortcutsOpen: v }),
  say: (text) => set({ notice: { text, at: Date.now() } }),
  setSignals: (assetId, sig) => set((s) => ({ signals: { ...s.signals, [assetId]: sig } })),
  setExportOpen: (v) => set({ exportOpen: v }),
}));

export const selectedClips = (s: { project: Project; selection: string[] }): Clip[] =>
  s.project.clips.filter((c) => s.selection.includes(c.id));
